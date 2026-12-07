// 面板可执行动作清单——勿手改（改动作需同步测试断言）。
// 面板启动时用它自检：目录声明的每个动作，面板 HANDLERS 都必须能执行；反之面板能力也应在目录里。
var FW_ACTION_NAMES = ["goals:claim","new-project","win:buy","win:campaign","win:cands","win:fire","win:hire","win:loan","win:meeting","win:mknew","win:mkstop","win:move","win:raise","win:real","win:set_founder_role","win:set_price","win:stress","win:style","win:test"];
if (typeof window !== "undefined") window.FW_ACTION_NAMES = FW_ACTION_NAMES;
