import { useState } from 'react';
import { ArrowDown, ArrowUp, CircleGauge, House, Layers3, MessageCircle, ReceiptText, Smartphone, Wifi } from 'lucide-react';

const features = [
  { key: 'billing', icon: ReceiptText, name: 'Bills and payments', description: 'See the amount due, review invoices and pay from your phone when online checkout is available.' },
  { key: 'speed', icon: CircleGauge, name: 'Speed test', description: 'Check download, upload and ping, and review previous tests.' },
  { key: 'feedback', icon: MessageCircle, name: 'Service feedback', description: 'Share feedback about your connection, package or add-ons.' },
];

const tabs = [
  [House, 'Home', ''],
  [CircleGauge, 'Speed', 'speed'],
  [Layers3, 'Add-ons', ''],
  [MessageCircle, 'Feedback', 'feedback'],
];

function BillingPreview() {
  return <>
    <div className="app-phone-card">
      <small>Total amount due</small><strong className="app-phone-amount">—</strong>
      <div className="app-phone-line"><span>Invoice balance</span><span>—</span></div>
      <div className="app-phone-line"><span>Due date</span><span>—</span></div>
    </div>
    <div className="app-phone-card"><strong>Invoice history</strong><small>View past invoices</small></div>
    <div className="app-phone-card"><strong>Payment history</strong><small>View recent payments</small></div>
  </>;
}

function SpeedPreview() {
  return <>
    <div className="app-phone-speed">
      <div><small>Mbps</small><strong>—</strong></div>
      <span>GO</span>
    </div>
    <div className="app-phone-card">
      <div className="app-phone-line"><span><ArrowDown size={13}/> Download</span><span>—</span></div>
      <div className="app-phone-line"><span><ArrowUp size={13}/> Upload</span><span>—</span></div>
      <div className="app-phone-line"><span>Ping</span><span>—</span></div>
    </div>
  </>;
}

function FeedbackPreview() {
  return <div className="app-phone-card app-phone-feedback">
    <strong>What would you like to review?</strong>
    <div className="app-phone-feedback-option"><i/> Overall feedback</div>
    <div className="app-phone-feedback-option"><i/> Service feedback</div>
    <div className="app-phone-feedback-option"><i/> Package feedback</div>
    <small>Write your feedback</small>
  </div>;
}

export function ConnectionAppShowcase() {
  const [active, setActive] = useState('billing');
  return <section id="app" className="connection-app-showcase" aria-labelledby="wancom-app" data-connection-reveal>
    <div className="connection-app-copy">
      <span className="connection-app-label"><Smartphone size={17} aria-hidden="true"/> WANCOM for Android</span>
      <h2 id="wancom-app">Your connection, in your pocket.</h2>
      <div className="connection-app-features" role="group" aria-label="Choose an Android app screen">
        {features.map(({ key, icon: Icon, name, description }) => <button key={key} type="button"
          aria-pressed={active === key} aria-controls="wancom-app-preview" onClick={() => setActive(key)}>
          <span className="connection-app-feature-icon"><Icon size={21} aria-hidden="true"/></span>
          <span><strong>{name}</strong><small>{description}</small></span>
        </button>)}
      </div>
    </div>
    <figure id="wancom-app-preview" className="connection-app-figure">
      <div className="app-phone" aria-hidden="true">
        <div className="app-phone-screen">
          <div className="app-phone-status"><Wifi size={14}/></div>
          <header className="app-phone-head">
            <img src="/assets/wancom-logo.png" alt="" width="83" height="29"/>
            <strong>{active === 'billing' ? 'Pay Bill' : active === 'speed' ? 'Speed Test' : 'Feedback'}</strong>
          </header>
          <div className="app-phone-body">
            {active === 'billing' ? <BillingPreview/> : active === 'speed' ? <SpeedPreview/> : <FeedbackPreview/>}
          </div>
          <div className="app-phone-tabbar">
            {tabs.map(([Icon, label, key]) => <span key={label} data-active={key === active}><Icon size={15}/>{label}</span>)}
          </div>
        </div>
      </div>
      <figcaption>Android app preview</figcaption>
    </figure>
  </section>;
}
