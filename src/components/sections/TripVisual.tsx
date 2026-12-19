import { routeFraction, handlingTime } from "../scene/tripTiming";
import Image from "next/image";
import type { CSSProperties } from "react";
import { H24Logo } from "@/components/ui/H24Logo";
import { VEHICLES } from "@/data/vehicles";
import "./trip-visual.css";

// Un exemple continu, jamais relié au tableau de bord ni à une course réelle.
const formats = [...VEHICLES].reverse();
const route = "M33 35 L74 35 94 55 146 55 170 79 209 79 226 96 272 96";
function MapPreview({ fraction }: { fraction: number }) {
  return (
    <svg viewBox="0 0 306 132" className="course-map">
      <defs>
        <pattern
          id="district"
          width="56"
          height="43"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(-24)"
        >
          <path d="M0 0H56V43H0Z M23 0V43 M0 18H23 M23 28H56" fill="none" stroke="#424650" strokeWidth="2" />
        </pattern>
      </defs>
      <rect width="306" height="132" fill="url(#district)" />
      <path d="M-5 76 Q64 128 131 93 T224 45 T311 63" fill="none" stroke="#335475" strokeWidth="12" />
      <path d={route} fill="none" stroke="#aaa" strokeWidth="3" strokeDasharray="5 5" />
      <path
        d={route}
        pathLength="1"
        strokeDasharray="1"
        strokeDashoffset={1 - fraction}
        fill="none"
        stroke="#ff9032"
        strokeWidth="4"
        strokeLinejoin="round"
      />
      <circle cx="33" cy="35" r="6" fill="#ff9032" stroke="white" strokeWidth="2" />
      <circle cx="272" cy="96" r="6" fill="white" stroke="#111" strokeWidth="2" />
      <g style={{ offsetPath: 'path("' + route + '")', offsetDistance: fraction * 100 + "%" }}>
        <circle r="15" fill="#ff852c" fillOpacity=".3" />
        <circle r="9" stroke="#fff" strokeWidth="2" fill="#f98321" />
        <path d="M-4 -4 5 0 -4 4 -2 0Z" fill="#fff" />
      </g>
    </svg>
  );
}

function Check() {
  return (
    <svg className="trip-check" viewBox="0 0 40 40">
      <circle cx="20" cy="20" r="20" fill="#86e4b7" />
      <path
        d="M10 20l7 7 13-14"
        fill="none"
        stroke="#0a3622"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        pathLength="1"
      />
    </svg>
  );
}

export function TripVisual({ step, progress }: { step: number; progress: number }) {
  const part = Math.max(0, Math.min(1, progress - step + 0.5));
  const track = routeFraction(progress);
  const selection = Math.min(3, Math.floor(part * 9));
  return (
    <div
      className={"story-visual beat-" + step}
      aria-hidden="true"
      style={{ "--turn": (part - 0.5) * 12 + "deg" } as CSSProperties}
    >
      <div key={step} className="story-object">
        {step === 0 && (
          <div className="sample-phone">
            <header>
              <H24Logo />
              <span>Nouvelle demande</span>
            </header>
            <MapPreview fraction={1} />
            <div className="course-stops">
              <div>
                <small>Enlèvement</small>Studio · Saint-Denis
              </div>
              <div>
                <small>Livraison</small>Bercy · Paris 12ᵉ
              </div>
            </div>
            <footer>
              Matériel vidéo <b>08 h 30</b>
            </footer>
          </div>
        )}
        {step === 1 && (
          <div className="format-options">
            {formats.map((v, i) => (
              <div key={v.size} className={selection === i ? "picked" : ""}>
                <Image src={v.poster} width={156} height={88} alt="" />
                <span>{v.size}</span>
              </div>
            ))}
          </div>
        )}
        {step === 2 && (
          <div className="sample-quote">
            <header>
              <H24Logo />
              <small>Exemple de devis</small>
            </header>
            <strong>Saint-Denis → Bercy</strong>
            <div>
              Transport audiovisuel<b>20 m³</b>
            </div>
            <div>
              Enlèvement<b>08 h 30</b>
            </div>
            <div>
              Hayon élévateur<b>Inclus</b>
            </div>
            <footer>
              Total HT <b>240 €</b>
            </footer>
            <small>Montant fictif, sans valeur commerciale</small>
          </div>
        )}
        {step === 3 && (
          <div className="dispatch-note">
            <Check />
            <div>
              <small>Dispatch H24</small>Course confirmée
            </div>
          </div>
        )}
        {step === 4 && (
          <div className="lift-note">
            <span>H24</span>
            {part < 0.32 ? "Ouverture du hayon" : part < 0.74 ? "Chargement du matériel" : "Matériel à bord"}
          </div>
        )}
        {step === 5 && (
          <div className="tracking">
            <MapPreview fraction={track} />
            <footer>
              Vers Bercy <b>Arrivée dans {Math.max(1, Math.ceil((1 - track) * 28))} min</b>
            </footer>
          </div>
        )}
        {step === 6 &&
          (handlingTime(progress) > 3.81 ? (
            <div className="lift-note">
              <span>Bercy</span>Déchargement du matériel
            </div>
          ) : (
            <div className="proof">
              <Check />
              <div>
                <small>Livraison signée</small>Facture archivée
              </div>
              <svg viewBox="0 0 118 48">
                <path
                  d="M3 32C24 17 42 1 36 7S3 46 21 41 65 4 57 9 31 39 44 31 60 17 58 26 70 21 72 24 74 28 79 26L114 13 M26 39L108 29"
                  stroke="currentColor"
                  fill="none"
                  pathLength="1"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              </svg>
            </div>
          ))}
      </div>
    </div>
  );
}
