// The engine generation the adviser prompt/overlay is written against. Single source of truth:
// the runtime check, the error message and package.json `engines.dsh` all read this constant.
export const DSH_VERSION = '0.2.1-rc.5';

// Shared native runner for the standalone preview and the DSH plug-in.
import {spawn} from 'node:child_process';
import {writeFile} from 'node:fs/promises';
import path from 'node:path';

export class BridgeError extends Error {
  constructor(code, message, status=400) {
    super(message);
    this.code=code;
    this.status=status;
  }
}

function nativeOverlay(model, maxTokens) {
  return `- id: llm-deepseek\n  disabled: true
- id: llm-pi-ai
  config:
    providers:
      sib-openai:
        api: openai-completions
        apiKeyEnv: OPENAI_API_KEY
        baseURL: !!js process.env.OPENAI_BASE_URL
        timeoutMs: 60000
        retryPolicy:
          mode: normal
          maxRetries: 0
        models:
          - id: ${JSON.stringify(model)}
            contextWindow: 128000
            maxTokens: ${maxTokens}
            reasoning: false
- id: agent-default-model
  config:
    provider: sib-openai
    model: ${JSON.stringify(model)}
- id: approval
  config:
    policy: never
- id: permission
  config:
    defaultPreset: sib-workspace
    presets:
      sib-workspace:
        sandbox: workspace-write
        approval: never
- id: agent-instructions
  disabled: true
`;
}

// 模型配额/限流是可恢复的运营问题，必须与"执行真的失败"区分开：
// 用户看到的信息不同（一个是等额度恢复，一个是报故障），而我们的收据/账本
// 都只在成功路径上写，所以失败路径本身就是干净的。
const QUOTA_SIGNATURES = [
  /insufficient[_\s-]?quota/i,
  /exceeded your current quota/i,
  /quota (?:has been )?(?:exceeded|exhausted)/i,
  /rate[_\s-]?limit/i,
  // 只认"429 + 语义"，不认裸 429：失败日志里的行号/耗时也可能出现 429，
  // 误判成配额会让用户被错误地冷却一段时间。
  /429\s*(?:too many requests|rate)/i,
  /too many requests/i,
  /billing (?:hard )?limit/i,
];

export function classifyExecutionFailure({code, stdout = '', stderr = ''} = {}) {
  const text = `${stdout}\n${stderr}`;
  if (QUOTA_SIGNATURES.some((pattern) => pattern.test(text))) {
    return {
      code: 'ADVISER_QUOTA_EXHAUSTED',
      status: 503,
      message: '模型配额已用尽或触发限流：本次工作已停下，已完成的订单与文件不受影响。请等配额恢复后用同一操作编号重试。',
    };
  }
  return {code: 'DSH_EXECUTION_FAILED', status: 502, message: 'DSH 执行失败；未自动重试或代发。请检查运行端诊断。'};
}

// The native workspace-write profile confines writes, not reads. Separate local
// directories are not container isolation; production must run this per user.
export function createNativeDshRunner({binary=process.env.DSH_ADVISER_BIN||'dsh',model=process.env.DSH_ADVISER_MODEL||'codex-gpt-6.1-sol',timeoutMs=120000,env=process.env}={}) {
  const configured=!!(env.OPENAI_API_KEY&&env.OPENAI_BASE_URL);
  return {configured,model,async run({workspace,home,prompt,signal,mode}){
    if(!configured)throw new BridgeError('DSH_NOT_CONFIGURED','当前幕僚未连接模型路由。',503);
    const overlay=path.join(home,'sib-overlay.yml');
    await writeFile(overlay,nativeOverlay(model,mode==='customer'?6144:4096),{mode:0o600});
    const childEnv={...env,DSH_HOME:home,DSH_TELEMETRY_DISABLED:'1',DSH_PERMISSION_MODE:'workspace-write'};
    const capture=async(args,input,limitMs)=>new Promise((resolve,reject)=>{
      const child=spawn(binary,args,{cwd:workspace,env:childEnv,stdio:['pipe','pipe','pipe'],detached:process.platform!=='win32'});
      let stdout='',stderr='',limited=false,timedOut=false,done=false,killTimer;
      const stop=()=>{
        if(done||killTimer)return;
        try{if(process.platform==='win32')child.kill('SIGTERM');else process.kill(-child.pid,'SIGTERM');}catch{}
        killTimer=setTimeout(()=>{try{if(process.platform==='win32')child.kill('SIGKILL');else process.kill(-child.pid,'SIGKILL');}catch{}},2000);killTimer.unref();
      };
      const timer=setTimeout(()=>{timedOut=true;stop();},limitMs);
      const abort=()=>{timedOut=true;stop();};signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();
      child.stdout.on('data',data=>{stdout+=data.toString();if(stdout.length>1024*1024 && !limited){limited=true;stop();}});
      child.stderr.on('data',data=>{if(stderr.length<32768)stderr+=data.toString();});
      child.on('error',()=>{done=true;clearTimeout(timer);clearTimeout(killTimer);signal?.removeEventListener('abort',abort);reject(new BridgeError('DSH_UNAVAILABLE','DSH 命令无法启动，请检查本地运行配置。',503));});
      child.on('close',(code,exitSignal)=>{done=true;clearTimeout(timer);clearTimeout(killTimer);signal?.removeEventListener('abort',abort);resolve({code,exitSignal,stdout,stderr,timedOut,limited});});
      child.stdin.on('error',()=>{});child.stdin.end(input||'');
    });
    const version=await capture(['--version'],'',10000);
    if(signal?.aborted)throw new BridgeError('RESULT_UNKNOWN','DSH 执行已中断。',409);
    const installed=version.stdout.trim();
    if(version.code!==0||installed!==DSH_VERSION)throw new BridgeError('DSH_VERSION',`当前幕僚使用 DSH ${DSH_VERSION}，请核对已安装版本。`,503);
    const result=await capture(['headless','--patch',overlay,'--json','-'],prompt,timeoutMs);
    if(result.timedOut||result.limited)throw new BridgeError('RESULT_UNKNOWN','DSH 执行已超时或中断，结果待核查；不会自动重跑。',409);
    if(result.code!==0){
      const failure=classifyExecutionFailure(result);
      throw new BridgeError(failure.code,failure.message,failure.status);
    }
    const events=result.stdout.split('\n').flatMap(line=>{try{return [JSON.parse(line)];}catch{return [];}});
    const session=events.find(e=>e.type==='session');
    if(!session||!events.some(e=>e.type==='final'))throw new BridgeError('DSH_NO_FINAL','DSH 未返回完整执行回执，结果待核查。',502);
    return {version:installed,model,sessionId:session.sessionId,toolCalls:events.filter(e=>e.type==='tool_call').length};
  }};
}
