import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { IspIcon } from './IspIcons.jsx';

const services = [
  { tone: 'mint', icon: 'router', name: 'Home broadband', description: 'Fibre internet for streaming, studying and working from home.', href: '#packages', action: 'See internet plans' },
  { tone: 'blue', icon: 'office', name: 'Business broadband', description: 'Keep your office connected for calls, cloud apps and day-to-day work.', href: 'https://www.wancom.net.pk/contact-us/', action: 'Talk to WANCOM' },
  { tone: 'lavender', icon: 'network', name: 'Dedicated connectivity', description: 'Ask about dedicated bandwidth and static IP options for your business.', href: 'https://www.wancom.net.pk/contact-us/', action: 'Ask about dedicated links' },
  { tone: 'sand', icon: 'support', name: 'Local branch support', description: 'Get help with your installation, billing or existing connection.', href: 'https://www.wancom.net.pk/contact-us/', action: 'Contact support' },
];

export function ConnectionServices() {
  const stage = useRef(null);
  const content = useRef(null);
  const rail = useRef(null);
  const [edges, setEdges] = useState({ start: true, end: false });

  function syncEdges(element) {
    const start = element.scrollLeft <= 2;
    const end = element.scrollLeft >= element.scrollWidth - element.clientWidth - 2;
    setEdges((previous) => previous.start === start && previous.end === end ? previous : { start, end });
  }

  useEffect(() => {
    const section = stage.current;
    const body = content.current;
    const track = rail.current;
    const desktop = window.matchMedia('(min-width: 820px) and (min-height: 620px) and (prefers-reduced-motion: no-preference)');
    let frame = 0;

    function scrollRail() {
      if (!section.hasAttribute('data-scroll-linked') || frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        if (!section.hasAttribute('data-scroll-linked')) return;
        const top = Number.parseFloat(getComputedStyle(body).top) || 0;
        const max = track.scrollWidth - track.clientWidth;
        track.scrollLeft = Math.max(0, Math.min(max, top - section.getBoundingClientRect().top));
      });
    }

    function measure() {
      const distance = track.scrollWidth - track.clientWidth;
      const linked = desktop.matches && distance > 2 && body.offsetHeight + 40 < window.innerHeight;
      section.toggleAttribute('data-scroll-linked', linked);
      if (linked) section.style.minHeight = `${body.offsetHeight + distance}px`;
      else section.style.removeProperty('min-height');
      syncEdges(track);
      scrollRail();
    }

    const observer = new ResizeObserver(measure);
    observer.observe(body);
    observer.observe(track);
    desktop.addEventListener('change', measure);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', scrollRail, { passive: true });
    measure();
    return () => {
      observer.disconnect();
      desktop.removeEventListener('change', measure);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', scrollRail);
      window.cancelAnimationFrame(frame);
    };
  }, []);

  function move(direction) {
    const track = rail.current;
    const section = stage.current;
    const max = track.scrollWidth - track.clientWidth;
    const step = track.firstElementChild?.getBoundingClientRect().width ?? track.clientWidth;
    const left = Math.max(0, Math.min(max, track.scrollLeft + direction * (step + 16)));
    if (section.hasAttribute('data-scroll-linked')) {
      const top = Number.parseFloat(getComputedStyle(content.current).top) || 0;
      window.scrollTo({ top: window.scrollY + section.getBoundingClientRect().top - top + left, behavior: 'smooth' });
    } else {
      const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
      track.scrollTo({ left, behavior });
    }
  }

  return <section id="about" ref={stage} className="connection-services-stage" aria-labelledby="wancom-services">
    <div ref={content} className="connection-services-content">
      <div className="connection-section-heading connection-services-heading">
        <div><h2 id="wancom-services">Internet for home and work.</h2><p>Explore WANCOM services and find the right point of contact.</p></div>
        <div className="connection-scroll-controls">
          <button type="button" aria-label="Previous service" disabled={edges.start} onClick={() => move(-1)}><ArrowLeft size={19} aria-hidden="true"/></button>
          <button type="button" aria-label="Next service" disabled={edges.end} onClick={() => move(1)}><ArrowRight size={19} aria-hidden="true"/></button>
        </div>
      </div>
      <div ref={rail} className="connection-services-rail" role="group" aria-label="WANCOM services" tabIndex={0} onScroll={(event) => syncEdges(event.currentTarget)}>
        {services.map(({ tone, icon, name, description, href, action }) => <article className={`connection-service-card connection-service-card--${tone}`} key={name}>
          <span className="connection-service-icon"><IspIcon name={icon} size={40}/></span>
          <h3>{name}</h3>
          <p>{description}</p>
          <a href={href}>{action} <ArrowRight size={16} aria-hidden="true"/></a>
        </article>)}
      </div>
    </div>
  </section>;
}
