"use client";

import { useId } from "react";
import styles from "./review-guardian.module.css";

/** A small, seamless guard-cat vignette. Its animation never represents progress. */
export function ReviewGuardian({ state, motion = "auto" }: {
  state: "checking" | "ready" | "attention";
  motion?: "auto" | "play" | "pause";
}) {
  const id = useId().replace(/:/g, "");
  const helmet = `${id}-helmet`;
  const fur = `${id}-fur`;
  const monsterGradient = `${id}-monster`;
  const shield = `${id}-shield`;
  const ground = `${id}-ground`;
  return (
    <svg className={styles.scene} data-state={state} data-motion={motion} viewBox="0 0 480 220" fill="none" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={helmet} x1="123" y1="71" x2="210" y2="155" gradientUnits="userSpaceOnUse">
          <stop stopColor="var(--pet-helmet-high)" /><stop offset="1" stopColor="var(--pet-helmet-low)" />
        </linearGradient>
        <linearGradient id={fur} x1="142" y1="81" x2="194" y2="162" gradientUnits="userSpaceOnUse">
          <stop stopColor="var(--pet-silver-high)" /><stop offset="1" stopColor="var(--pet-silver-low)" />
        </linearGradient>
        <linearGradient id={monsterGradient} x1="312" y1="102" x2="353" y2="160" gradientUnits="userSpaceOnUse">
          <stop stopColor="var(--pet-monster-high)" /><stop offset="1" stopColor="var(--pet-monster-low)" />
        </linearGradient>
        <linearGradient id={shield} x1="200" y1="109" x2="237" y2="149" gradientUnits="userSpaceOnUse">
          <stop stopColor="var(--pet-gold-high)" /><stop offset="1" stopColor="var(--pet-gold-low)" />
        </linearGradient>
        <radialGradient id={ground} cx="0" cy="0" r="1" gradientTransform="translate(240 150) scale(188 66)" gradientUnits="userSpaceOnUse">
          <stop stopColor="var(--pet-stage)" /><stop offset="1" stopColor="var(--pet-stage)" stopOpacity="0" />
        </radialGradient>
      </defs>

      <ellipse cx="240" cy="143" rx="193" ry="65" fill={`url(#${ground})`} />
      <path d="M67 177H411" stroke="var(--pet-stage-line)" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M83 177H103M379 177H394" stroke="var(--pet-stage-detail)" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="102" cy="84" r="3" fill="var(--pet-stage-detail)" />
      <circle cx="389" cy="99" r="2.5" fill="var(--pet-lavender-detail)" />
      <circle cx="280" cy="62" r="2" fill="var(--pet-stage-detail)" />
      <path d="M120 53V63M115 58H125" stroke="var(--pet-stage-detail)" strokeWidth="2" strokeLinecap="round" />
      <path d="M365 63V73M360 68H370" stroke="var(--pet-lavender-detail)" strokeWidth="2" strokeLinecap="round" />

      <g className={styles.paper}>
        <rect x="90" y="104" width="49" height="64" rx="7" fill="var(--pet-shadow)" opacity=".45" transform="rotate(-13 90 104)" />
        <g transform="rotate(-13 90 101)">
          <path d="M97 101H125L138 114V158C138 162 135 165 131 165H97C93 165 90 162 90 158V108C90 104 93 101 97 101Z" fill="var(--pet-paper)" stroke="var(--pet-silver-line)" strokeWidth="1.5" />
          <path d="M125 101V109C125 112 127 114 130 114H138" fill="var(--pet-paper-fold)" />
          <path d="M103 122H124M103 129H126M103 136H120" stroke="var(--pet-paper-line)" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M103 147H115" stroke="var(--pet-paper-line)" strokeWidth="3" strokeLinecap="round" />
        </g>
      </g>

      <ellipse className={styles.catShadow} cx="176" cy="174" rx="44" ry="5.5" fill="var(--pet-shadow)" opacity=".15" />
      <g className={styles.speedLines} stroke="var(--pet-speed-line)" strokeLinecap="round">
        <path d="M110 122H134M99 137H129M113 151H132" strokeWidth="3" />
        <path d="M106 130H120M105 146H120" strokeWidth="1.5" />
      </g>
      <g className={styles.runDust} fill="var(--pet-dust)">
        <ellipse cx="136" cy="170" rx="9" ry="5" /><ellipse cx="123" cy="174" rx="6" ry="3" />
      </g>
      <g className={styles.cat} data-actor="guardian">
        <g className={styles.cape}>
          <path d="M159 123C146 127 136 142 127 159C140 157 143 166 152 164C161 157 167 145 172 134Z" fill="var(--pet-cape)" />
          <path d="M155 130C148 142 143 151 138 156" stroke="var(--pet-cape-line)" strokeWidth="2" strokeLinecap="round" />
        </g>
        <path d="M151 150C132 148 129 160 137 164C145 168 150 158 152 159" stroke="var(--pet-silver-low)" strokeWidth="10" strokeLinecap="round" />
        <path d="M151 140C151 124 161 116 176 117C192 118 201 131 201 148V158C201 164 196 167 189 167H162C153 167 150 163 151 155Z" fill={`url(#${fur})`} stroke="var(--pet-silver-line)" strokeWidth="1.5" />
        <ellipse cx="174" cy="146" rx="15" ry="18" fill="var(--pet-silver-high)" />
        <path d="M158 163V169C158 172 162 174 167 173H174V163M182 163V173H190C195 173 198 171 197 167L195 161" fill="var(--pet-silver-mid)" stroke="var(--pet-silver-line)" strokeWidth="1.5" strokeLinejoin="round" />
        <g className={styles.head}>
          <path d="M145 94L143 64C143 60 146 58 149 60L165 75M184 75L201 61C204 59 207 60 206 65L204 97" fill="var(--pet-silver-mid)" stroke="var(--pet-silver-line)" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M149 69L151 84L160 78M190 78L200 69L199 84" fill="var(--pet-inner-ear)" />
          <path d="M139 96C138 79 153 70 175 70C198 70 211 80 210 98L207 111C204 127 192 133 175 133C156 133 143 125 141 111Z" fill={`url(#${fur})`} stroke="var(--pet-silver-line)" strokeWidth="1.5" />
          <path d="M141 96C141 78 155 70 175 70C196 70 210 79 210 96L201 96C196 86 190 83 175 83C160 83 152 87 148 96Z" fill={`url(#${helmet})`} />
          <path d="M170 71H180L183 83H167Z" fill="var(--pet-helmet-detail)" />
          <circle cx="175" cy="78" r="4.5" fill="var(--pet-silver-high)" />
          <path d="M173 78L174.5 79.5L177 76.5" stroke="var(--pet-helmet-low)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          <g className={styles.eyes} stroke="var(--pet-feature)" strokeWidth="2.8" strokeLinecap="round">
            <path d="M159 102V106M190 102V106" />
          </g>
          <ellipse cx="151" cy="111" rx="5.5" ry="3.2" fill="var(--pet-cheek)" opacity=".7" />
          <ellipse cx="198" cy="111" rx="5.5" ry="3.2" fill="var(--pet-cheek)" opacity=".7" />
          <path d="M172 110H178L175 113Z" fill="var(--pet-nose)" />
          <path d="M175 113C175 118 170 119 168 116M175 113C175 118 180 119 182 116" stroke="var(--pet-feature-soft)" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M138 107L147 109M137 114L147 113M203 109L212 107M203 113L213 114" stroke="var(--pet-whisker)" strokeWidth="1.4" strokeLinecap="round" />
        </g>
        <path d="M154 125C165 133 187 134 198 124L200 131C189 140 166 140 154 132Z" fill="var(--pet-cape)" />
        <path d="M179 136L186 154L193 141L186 134" fill="var(--pet-helmet-high)" />
        <path d="M195 141L210 135" stroke="var(--pet-silver-mid)" strokeWidth="11" strokeLinecap="round" />
        <g className={styles.shield}>
          <path d="M216 107L239 117L237 137C235 150 225 158 216 162C206 158 196 150 194 137L193 117Z" fill="var(--pet-shadow)" opacity=".13" transform="translate(1 3)" />
          <path d="M215 105L238 115L236 135C234 148 224 156 215 160C205 156 195 148 193 135L192 115Z" fill={`url(#${shield})`} stroke="var(--pet-gold-line)" strokeWidth="3" strokeLinejoin="round" />
          <path d="M215 112L231 119L230 134C229 143 222 150 215 153C208 150 201 143 200 134L199 119Z" stroke="var(--pet-gold-line)" strokeWidth="1.2" />
          <path d="M215 122L218 128L225 129L220 134L221 141L215 138L209 141L210 134L205 129L212 128Z" fill="var(--pet-star-core)" />
          <path d="M200 118L207 115" stroke="var(--pet-star-core)" strokeWidth="2.5" strokeLinecap="round" opacity=".7" />
        </g>
      </g>

      <g className={styles.attack} data-actor="projectile">
        <path d="M231 124H251M225 131H248M236 138H254" stroke="var(--pet-gold-trail)" strokeWidth="2" strokeLinecap="round" opacity=".8" />
        <path d="M244 131H281" stroke="var(--pet-gold-trail)" strokeWidth="7" strokeLinecap="round" opacity=".35" />
        <path d="M252 131H274" stroke="var(--pet-gold-trail)" strokeWidth="3" strokeLinecap="round" />
        <path d="M281 118L285 127L295 131L285 135L281 145L277 135L267 131L277 127Z" fill="var(--pet-gold)" />
        <path d="M281 124L283 129L289 131L283 133L281 139L279 133L273 131L279 129Z" fill="var(--pet-star-core)" />
      </g>
      <g className={styles.attackSecond}>
        <path d="M238 130H264M232 138H258M246 146H267" stroke="var(--pet-gold-trail)" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M281 119L286 132L299 137L286 142L281 155L276 142L263 137L276 132Z" fill="var(--pet-gold)" />
        <path d="M281 127L284 134L291 137L284 140L281 147L278 140L271 137L278 134Z" fill="var(--pet-star-core)" />
      </g>

      <g className={styles.shockwave}>
        <circle cx="319" cy="132" r="19" stroke="var(--pet-gold-trail)" strokeWidth="3" />
        <circle cx="319" cy="132" r="10" stroke="var(--pet-gold)" strokeWidth="2" />
      </g>
      <g className={styles.shockwaveSecond}>
        <circle cx="322" cy="137" r="22" stroke="var(--pet-gold-trail)" strokeWidth="3" />
        <path d="M321 104V114M321 160V170M289 137H299M345 137H355M298 114L305 121M339 155L347 163M345 112L338 119M304 156L297 163" stroke="var(--pet-gold)" strokeWidth="2.5" strokeLinecap="round" />
      </g>

      <g className={styles.monsters}>
        <ellipse cx="329" cy="174" rx="28" ry="4" fill="var(--pet-shadow)" opacity=".14" />
        <g className={styles.monster} data-actor="monster">
          <path d="M307 116L304 103C303 99 306 98 309 101L319 111M337 111L349 102C352 100 354 101 352 105L348 119" fill="var(--pet-monster-high)" />
          <path d="M301 139C301 119 313 110 328 110C345 110 357 122 357 142V157C357 163 351 164 347 160C343 169 335 170 330 163C324 171 315 169 313 162C307 167 301 164 301 157Z" fill={`url(#${monsterGradient})`} />
          <path d="M307 142C304 148 300 149 296 147M352 141C358 139 362 141 362 145" stroke="var(--pet-monster-low)" strokeWidth="7" strokeLinecap="round" />
          <ellipse cx="319" cy="133" rx="7" ry="8" fill="var(--pet-silver-high)" /><ellipse cx="338" cy="133" rx="7" ry="8" fill="var(--pet-silver-high)" />
          <ellipse cx="317" cy="134" rx="2.5" ry="3.5" fill="var(--pet-monster-feature)" /><ellipse cx="336" cy="134" rx="2.5" ry="3.5" fill="var(--pet-monster-feature)" />
          <path d="M325 149C328 146 331 146 334 149" stroke="var(--pet-monster-feature-soft)" strokeWidth="2" strokeLinecap="round" />
          <ellipse cx="311" cy="143" rx="4" ry="2" fill="var(--pet-monster-cheek)" opacity=".8" /><ellipse cx="348" cy="143" rx="4" ry="2" fill="var(--pet-monster-cheek)" opacity=".8" />
        </g>
        <ellipse cx="387" cy="174" rx="21" ry="3.5" fill="var(--pet-shadow)" opacity=".12" />
        <g className={styles.littleMonster}>
          <path d="M370 138L368 127L378 134M390 134L399 125L398 140" fill="var(--pet-monster-soft)" />
          <path d="M367 153C367 139 374 131 386 131C398 131 406 140 406 153V164C406 169 400 171 396 166C392 172 386 172 382 168C376 173 367 171 367 165Z" fill="var(--pet-monster-soft)" />
          <ellipse cx="378" cy="150" rx="5" ry="6" fill="var(--pet-silver-high)" /><ellipse cx="393" cy="150" rx="5" ry="6" fill="var(--pet-silver-high)" />
          <circle cx="376.5" cy="151" r="2" fill="var(--pet-monster-feature)" /><circle cx="391.5" cy="151" r="2" fill="var(--pet-monster-feature)" />
          <path d="M384 161H389" stroke="var(--pet-monster-feature-soft)" strokeWidth="2" strokeLinecap="round" />
        </g>
        <g className={styles.impact} stroke="var(--pet-gold)" strokeWidth="2" strokeLinecap="round">
          <path d="M296 111L292 105M291 120L285 118M303 105L302 99" />
        </g>
      </g>

      <g className={styles.success}>
        <circle cx="332" cy="127" r="31" fill="var(--pet-ready-wash)" />
        <circle cx="332" cy="127" r="24" fill="var(--pet-ready)" />
        <path d="M321 127L329 135L344 119" stroke="var(--pet-ready-check)" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M299 96V106M294 101H304M364 144V152M360 148H368" stroke="var(--pet-stage-detail)" strokeWidth="2" strokeLinecap="round" />
        <circle cx="362" cy="107" r="3" fill="var(--pet-gold)" />
      </g>

      <g className={styles.dust}>
        <circle cx="249" cy="98" r="2.5" fill="var(--pet-stage-detail)" />
        <path d="M263 157V164M259.5 160.5H266.5" stroke="var(--pet-gold)" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="224" cy="69" r="2" fill="var(--pet-gold)" />
      </g>
    </svg>
  );
}
