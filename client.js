window.__ModuleLoader__.load({
  id: 'dsh-plugin-still-in-business',
  factory(require) {
    const {createElement: h, useEffect, useRef, useState} = require('react');

    // ===== 托管壳：纯单机游戏外壳（侧栏入口 + 主区 iframe），不套用聊天浮窗样式 =====
    const frameStyle = {border: '0', width: '100%', height: '100%', display: 'block', background: '#f4f3ee'};
    const noticeStyle = {
      height: '100%', display: 'grid', placeItems: 'center', padding: '24px',
      font: "14px/1.7 'PingFang SC','Microsoft YaHei',system-ui,sans-serif", color: '#52685c',
    };
    function safePanelUrl(value) {
      try {
        const url = new URL(value, document.baseURI);
        return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
      } catch { return null; }
    }

    // 词条：只用于外壳文案，不碰宿主界面
    const DICT = {
      zh: {
        appTitle:'活过第一年', loadingPanel:'正在加载经营面板…', panelUnset:'《活过第一年》面板暂未配置。', connectFail:'暂时无法连接《活过第一年》，请稍后重试。',
      },
      en: {
        appTitle:'Still in Business', loadingPanel:'Loading the business panel…', panelUnset:'The Still in Business panel is not configured yet.', connectFail:'Cannot reach Still in Business right now — please try again later.',
      },
    };

    function Icon() {
      return h('svg', {width:18, height:18, viewBox:'0 0 24 24', fill:'none', stroke:'currentColor', strokeWidth:1.6, 'aria-hidden':true},
        h('path', {d:'M3 10h18M5 10v10h14V10M3 10l3-6h12l3 6M9 20v-6h6v6', strokeLinecap:'round', strokeLinejoin:'round'}));
    }

    return {
      name: 'still-in-business',
      inject: ['slots', 'locale'],
      apply(ctx) {
        if (ctx.locale && typeof ctx.locale.register === 'function') {
          ctx.effect(() => ctx.locale.register('sibChat', DICT), 'still-in-business: shell dictionaries');
        }
        let rawT;
        try { rawT = ctx.locale.bind('sibChat'); }
        catch { rawT = key => DICT.zh[key] || key; }
        const t = (key, params) => {
          let value;
          try { value = rawT(key, params); } catch { value = undefined; }
          if (typeof value !== 'string' || !value) value = DICT.zh[key] || key;
          return value.replace(/\{(\w+)\}/g, (_, name) => params && params[name] != null ? params[name] : '');
        };

        function Panel(props) {
          const [panelUrl, setPanelUrl] = useState(null);
          const [message, setMessage] = useState(t('loadingPanel'));
          const iframeRef = useRef(null);
          const tt = props && props.t ? props.t : t;
          useEffect(() => {
            let alive = true;
            fetch(new URL('api/still-in-business/panel/config', document.baseURI).href, {headers:{Accept:'application/json'}})
              .then(r => r.json())
              .then(data => {
                if (!alive) return;
                const url = data.ok ? safePanelUrl(data.panelUrl) : null;
                if (url) setPanelUrl(url);
                else setMessage(data.message || tt('panelUnset'));
              })
              .catch(() => { if (alive) setMessage(tt('connectFail')); });
            return () => { alive = false; };
          }, []);
          if (panelUrl) return h('div', {className:'sib-stage', style:{position:'relative', width:'100%', height:'100%'}},
            h('iframe', {ref:iframeRef, src:panelUrl, title:'Still in Business', style:frameStyle})
          );
          return h('div', {role:'status', style:noticeStyle}, message);
        }

        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name:'sidebar.panellist', id:'still-in-business', order:51, label:() => t('appTitle'),
        }, Icon));
        ctx.slots.inject('main', () => ctx.slots.register({name:'main', key:'still-in-business', locale:'sibChat'},
          props => h(Panel, {t:props && props.t ? props.t : t})));
      },
    };
  },
});
