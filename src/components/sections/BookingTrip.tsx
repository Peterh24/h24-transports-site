"use client";

import { useEffect, useRef, useState } from "react";
import { TripVisual } from "./TripVisual";
import { SITE } from "@/data/site";
import { BOOKING_STEPS as STEPS } from "@/data/booking-steps";

/**
 * Le parcours d'une réservation, de la demande à la livraison : sept haltes.
 * Les hauteurs des haltes pilotent la scène 3D (`journey`) qui
 * fait avancer le camion de l'une à l'autre au rythme du défilement. La barre
 * du bas montre où l'on en est et permet de sauter à une halte.
 * Les textes vivent dans `@/data/booking-steps`.
 */
export function BookingTrip() {
  const ref = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const [state, setState] = useState({ on: false, s: 0 });

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    let raf = 0;
    const mount = host.current!;
    let scene: ReturnType<typeof import("../scene/journey").journey> | undefined;
    let disposed = false;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        import("../scene/journey")
          .then(({ journey }) => {
            if (disposed) return;
            scene = journey(mount);
            onScroll();
          })
          .catch(() => {
            mount.classList.add("fallback");
          });
      },
      { rootMargin: "600px" },
    );
    observer.observe(root);
    const steps = Array.from(root.querySelectorAll<HTMLElement>(".trip-step"));
    const update = () => {
      raf = 0;
      const mid = window.innerHeight / 2;
      const ys = steps.map((el) => {
        const r = el.getBoundingClientRect();
        return r.top + r.height / 2;
      });
      let s = 0;
      if (mid >= ys[ys.length - 1]) s = ys.length - 1;
      else if (mid > ys[0]) {
        for (let i = 0; i < ys.length - 1; i++) {
          if (mid < ys[i + 1]) {
            s = i + (mid - ys[i]) / (ys[i + 1] - ys[i]);
            break;
          }
        }
      }
      const r = root.getBoundingClientRect();
      const on = r.top < window.innerHeight * 0.3 && r.bottom > window.innerHeight * 0.55;
      scene?.update(s, r.top < innerHeight && r.bottom > 0);
      setState((p) => (p.on === on && p.s === s ? p : { on, s }));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      disposed = true;
      observer.disconnect();
      scene?.dispose();
      cancelAnimationFrame(raf);
    };
  }, []);

  const goTo = (i: number) => {
    const el = ref.current?.querySelectorAll<HTMLElement>(".trip-step")[i];
    if (!el) return;
    const r = el.getBoundingClientRect();
    window.scrollTo({
      top: r.top + window.scrollY + r.height / 2 - window.innerHeight / 2,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  };

  const current = Math.round(state.s);
  const pct = (state.s / (STEPS.length - 1)) * 100;

  return (
    <div className="trip" ref={ref} id="parcours">
      <div className="scene" ref={host} aria-hidden="true" />
      <div className="trip-intro">
        <span className="trip-kicker">Le parcours d&apos;une réservation</span>
        <h2 className="display-l">
          De la demande <span className="accent">à la livraison.</span>
        </h2>
        <p>Suivez une course fictive de Saint-Denis à Bercy en faisant défiler la page.</p>
        <a className="trip-skip" href="#apres-parcours">
          Passer le parcours <span className="arrow" />
        </a>
      </div>

      <div className="trip-overlay" aria-live="polite">
        <TripVisual step={current} progress={state.s} />
        {STEPS.map((st, i) => (
          <section
            className="trip-description"
            inert={i !== current}
            key={st.short}
            aria-label={`Étape ${i + 1} : ${st.short}`}
          >
            <div className={`trip-card${current === i ? " is-current" : ""}`}>
              <span className="trip-index">
                0{i + 1} · {st.short} · {st.kicker}
              </span>
              <h3 className="trip-title">{st.title}</h3>
              <p>{st.text}</p>
              <ul className="trip-tags">
                {st.tags.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
              {i === STEPS.length - 1 && (
                <a className="btn btn-primary" href={SITE.dashboard.order}>
                  Commander un transport <span className="arrow" />
                </a>
              )}
            </div>
          </section>
        ))}
      </div>
      {STEPS.map((st) => (
        <div key={st.short} className="trip-step" aria-hidden="true" />
      ))}
      <span id="apres-parcours" />

      {/* Feuille de route, en haut : la course en cours de lecture. */}
      <div className={`trip-hud${state.on ? " is-on" : ""}`} aria-hidden="true">
        <span className="trip-hud-dot" />
        <span>Exemple · Saint-Denis → Bercy</span>
        <span className="tnum">
          Étape 0{current + 1} / 0{STEPS.length}
        </span>
        <span className="tnum">{Math.round(pct)} %</span>
      </div>

      {/* Ligne des haltes, en bas. */}
      <nav className={`trip-line${state.on ? " is-on" : ""}`} aria-label="Étapes de la réservation">
        <div className="trip-line-track">
          <span className="trip-line-fill" style={{ width: `${pct}%` }} />
          <span className="trip-line-truck" style={{ left: `${pct}%` }} />
        </div>
        <ol>
          {STEPS.map((st, i) => (
            <li key={st.short} className={i === current ? "is-done is-current" : i < current ? "is-done" : ""}>
              <button
                type="button"
                aria-current={i === current ? "step" : undefined}
                onClick={() => goTo(i)}
                tabIndex={state.on ? 0 : -1}
                aria-label={`Étape ${i + 1} : ${st.short}`}
              >
                <i aria-hidden="true" />
                <span className="tnum">0{i + 1}</span>
                <b>{st.short}</b>
              </button>
            </li>
          ))}
        </ol>
      </nav>
    </div>
  );
}
