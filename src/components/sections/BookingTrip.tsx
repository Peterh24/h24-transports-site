"use client";

import { useEffect, useRef, useState } from "react";
import { SITE } from "@/data/site";
import { BOOKING_STEPS as STEPS } from "@/data/booking-steps";

/**
 * Le parcours d'une réservation, de la demande à la livraison : sept haltes.
 * Chaque halte porte le repère `data-cam="trip"` : la scène 3D (`TruckScene`)
 * fait avancer le camion de l'une à l'autre au rythme du défilement. La barre
 * du bas montre où l'on en est et permet de sauter à une halte.
 * Les textes vivent dans `@/data/booking-steps`.
 */
export function BookingTrip() {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState({ on: false, s: 0 });

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const steps = Array.from(root.querySelectorAll<HTMLElement>(".trip-step"));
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
      setState((p) => (p.on === on && Math.abs(p.s - s) < 0.004 ? p : { on, s }));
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
      cancelAnimationFrame(raf);
    };
  }, []);

  const goTo = (i: number) => {
    const el = ref.current?.querySelectorAll<HTMLElement>(".trip-step")[i];
    if (!el) return;
    const r = el.getBoundingClientRect();
    window.scrollTo({ top: r.top + window.scrollY + r.height / 2 - window.innerHeight / 2, behavior: "smooth" });
  };

  const current = Math.round(state.s);
  const pct = (state.s / (STEPS.length - 1)) * 100;

  return (
    <div className="trip" ref={ref} id="parcours">
      <div className="trip-intro">
        <span className="trip-kicker">Le parcours d&apos;une réservation</span>
        <h2 className="display-l">
          De la demande <span className="accent">à la livraison.</span>
        </h2>
        <p>Faites défiler : le camion avance, halte après halte.</p>
        <a className="trip-skip" href="#apres-parcours">
          Passer le parcours <span className="arrow" />
        </a>
      </div>

      {STEPS.map((st, i) => (
        <section className="trip-step" data-cam="trip" key={st.short} aria-label={`Étape ${i + 1} : ${st.short}`}>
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
      <span id="apres-parcours" />

      {/* Feuille de route, en haut : la course en cours de lecture. */}
      <div className={`trip-hud${state.on ? " is-on" : ""}`} aria-hidden="true">
        <span className="trip-hud-dot" />
        <span>Demande → Livraison</span>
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
            <li key={st.short} className={i < state.s + 0.02 ? (i === current ? "is-done is-current" : "is-done") : ""}>
              <button
                type="button"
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
