////////////////////////////////////////////////////////////////////////////////??PACKAGES
import type { ReactNode } from 'react';
import type { Task } from '@pdf-editor/contracts';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import styles from './Sheet.module.css';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * A page of a document with one thing being done to it, in the editor's own marks: the outline of a line that is typed in,
 * the fields of a form, a redaction. It says at a glance what a page of the site is for. On a grid of 132 by 172.
 */
const Sheet = ({ task, small = false }: { task?: Task; small?: boolean }) => (
  <span className={`${styles.sheet} ${small ? styles.small : styles.large} ${task === 'merge' ? styles.pile : ''}`}>
    <svg viewBox="0 0 132 172" aria-hidden="true">
      {task ? DRAWINGS[task] : EVERYTHING}
    </svg>
  </span>
);

const Title = () => <rect x="14" y="16" width="58" height="7" rx="2" className={styles.title} />;

/** Lines of print, each at its height and as long as it is. */
const Words = ({ lines }: { lines: ReadonlyArray<readonly [y: number, width: number]> }) => (
  <>
    {lines.map(([y, width]) => (
      <rect key={y} x="14" y={y} width={width} height="4" rx="1.5" className={styles.words} />
    ))}
  </>
);

/** A line that is being typed in, with the caret after its words. */
const ChosenLine = ({ y }: { y: number }) => (
  <>
    <rect x="9" y={y} width="114" height="17" rx="2" className={styles.choice} />
    <rect x="14" y={y + 6} width="56" height="5" rx="1.5" className={styles.ink} />
    <rect x="73" y={y + 3.5} width="1.5" height="10" className={styles.ink} />
  </>
);

const Field = ({ y, answer = 0 }: { y: number; answer?: number }) => (
  <>
    <rect x="14.5" y={y} width="103" height="15" rx="2" className={styles.field} />
    {answer > 0 && <rect x="20" y={y + 5} width={answer} height="5" rx="1.5" className={styles.ink} />}
  </>
);

const Tick = ({ y, width, isTicked = false }: { y: number; width: number; isTicked?: boolean }) => (
  <>
    <rect x="14.5" y={y} width="11" height="11" rx="2" className={styles.field} />
    {isTicked && <path d={`M17 ${y + 5.6}l2.4 2.6l4 -5`} className={styles.stroke} />}
    <rect x="32" y={y + 3.5} width={width} height="4" rx="1.5" className={styles.words} />
  </>
);

const Signature = ({ y }: { y: number }) => (
  <path
    d={`M22 ${y}c5 -17 12 -26 15 -21c3 6 -9 23 -11 21c-1 -3 12 -13 16 -13c4 1 -4 11 -1 12c3 1 7 -11 11 -10c3 1 -4 10 0 10c4 0 6 -12 10 -11c3 1 -2 10 2 10c6 -1 13 -7 22 -8`}
    className={styles.stroke}
  />
);

/** A photograph: a hill and the sun. */
const Picture = ({ x, y, width, height }: { x: number; y: number; width: number; height: number }) => (
  <g transform={`translate(${x} ${y}) scale(${width / 104} ${height / 82})`}>
    <rect width="104" height="82" className={styles.words} />
    <circle cx="78" cy="22" r="8" className={styles.title} />
    <path d="M0 70l28 -34l22 24l16 -14l38 30v6H0z" className={styles.title} />
  </g>
);

const EVERYTHING = (
  <>
    <Title />
    <ChosenLine y={33} />
    <Words
      lines={[
        [58, 104],
        [69, 104],
        [80, 72],
      ]}
    />
    <rect x="50" y="66.5" width="42" height="9" className={styles.redaction} />
    <Field y={94} answer={44} />
    <Signature y={146} />
    <rect x="14" y="152" width="80" height="1.5" className={styles.words} />
  </>
);

const DRAWINGS: Record<Task, ReactNode> = {
  'edit-text': (
    <>
      <Title />
      <Words
        lines={[
          [36, 104],
          [47, 92],
        ]}
      />
      <ChosenLine y={58} />
      <Words
        lines={[
          [82, 104],
          [93, 98],
          [104, 104],
          [115, 60],
          [134, 104],
          [145, 84],
        ]}
      />
    </>
  ),
  'fill-form': (
    <>
      <Title />
      <rect x="14" y="35" width="30" height="4" rx="1.5" className={styles.words} />
      <Field y={43} answer={52} />
      <rect x="14" y="67" width="40" height="4" rx="1.5" className={styles.words} />
      <Field y={75} answer={34} />
      <Tick y={102} width={60} isTicked />
      <Tick y={120} width={44} />
      <Tick y={138} width={52} />
    </>
  ),
  sign: (
    <>
      <Title />
      <Words
        lines={[
          [36, 104],
          [47, 98],
          [58, 104],
          [69, 70],
        ]}
      />
      <rect x="14" y="140" width="84" height="1.5" className={styles.words} />
      <rect x="13" y="98" width="86" height="39" className={styles.choice} />
      <Signature y={129} />
      {[13, 99].flatMap(x => [98, 137].map(y => <circle key={`${x} ${y}`} cx={x} cy={y} r="3" className={styles.handle} />))}
    </>
  ),
  redact: (
    <>
      <Title />
      <Words
        lines={[
          [36, 104],
          [47, 104],
          [58, 88],
          [77, 104],
          [88, 96],
          [99, 104],
          [110, 64],
          [129, 104],
          [140, 78],
        ]}
      />
      <rect x="44" y="33.5" width="50" height="9" className={styles.redaction} />
      <rect x="14" y="55.5" width="38" height="9" className={styles.redaction} />
      <rect x="58" y="96" width="60" height="10" className={styles.marked} />
    </>
  ),
  merge: (
    <>
      <Title />
      <rect x="14" y="34" width="104" height="48" className={styles.words} />
      <path d="M14 74l26 -22l20 16l16 -12l42 26H14z" className={styles.title} />
      <Words
        lines={[
          [94, 104],
          [105, 104],
          [116, 86],
          [135, 104],
          [146, 56],
        ]}
      />
    </>
  ),
  compress: (
    <>
      <Title />
      <rect x="14" y="34" width="104" height="74" className={styles.choice} />
      <Picture x={14} y={62} width={64} height={46} />
      <path d="M108 44l-20 14m0 -9v9h9" className={styles.stroke} />
      <Words
        lines={[
          [120, 104],
          [131, 92],
          [142, 60],
        ]}
      />
    </>
  ),
  convert: (
    <>
      <Title />
      <Words
        lines={[
          [36, 104],
          [47, 80],
        ]}
      />
      <Picture x={14} y={64} width={104} height={82} />
      <rect x="9" y="59" width="114" height="92" className={styles.outline} />
    </>
  ),
  ocr: (
    <>
      <g transform="rotate(-2 66 86)">
        <Title />
        <Words
          lines={[
            [36, 104],
            [47, 96],
            [58, 104],
            [69, 72],
            [100, 104],
            [111, 88],
            [122, 104],
            [133, 58],
          ]}
        />
      </g>
      <rect x="6" y="76" width="120" height="14" className={styles.choice} />
      <path d="M6 20v-14h14M126 20v-14h-14M6 152v14h14M126 152v14h-14" className={styles.stroke} />
    </>
  ),
  compare: (
    <>
      <Title />
      <Words
        lines={[
          [36, 104],
          [47, 92],
          [84, 104],
          [95, 104],
          [106, 66],
          [143, 80],
        ]}
      />
      <rect x="10" y="60" width="70" height="12" rx="2" className={styles.earlier} />
      <rect x="14" y="64" width="50" height="4" rx="1.5" className={styles.ink} />
      <rect x="10" y="119" width="96" height="12" rx="2" className={styles.later} />
      <rect x="14" y="123" width="78" height="4" rx="1.5" className={styles.ink} />
    </>
  ),
  comment: (
    <>
      <Title />
      <rect x="10" y="44" width="78" height="10" className={styles.highlight} />
      <Words
        lines={[
          [36, 104],
          [47, 98],
          [58, 104],
          [69, 60],
          [138, 104],
          [149, 72],
        ]}
      />
      <path d="M44 86h70a4 4 0 0 1 4 4v24a4 4 0 0 1 -4 4h-52l-10 9v-9h-8a4 4 0 0 1 -4 -4v-24a4 4 0 0 1 4 -4z" className={styles.choice} />
      <rect x="49" y="95" width="56" height="4" rx="1.5" className={styles.ink} />
      <rect x="49" y="105" width="38" height="4" rx="1.5" className={styles.ink} />
    </>
  ),
  'create-form': (
    <>
      <Title />
      <rect x="14" y="35" width="30" height="4" rx="1.5" className={styles.words} />
      <Field y={43} />
      <rect x="14" y="67" width="40" height="4" rx="1.5" className={styles.words} />
      <rect x="14" y="75" width="104" height="17" className={styles.choice} />
      {[14, 118].flatMap(x => [75, 92].map(y => <circle key={`${x} ${y}`} cx={x} cy={y} r="3" className={styles.handle} />))}
      <Tick y={104} width={60} />
      <Tick y={121} width={44} />
      <path d="M14 152h84" className={styles.line} />
    </>
  ),
  crop: (
    <>
      <Title />
      <Words
        lines={[
          [36, 104],
          [47, 98],
          [58, 104],
          [69, 90],
          [88, 104],
          [99, 96],
          [110, 104],
          [121, 64],
          [140, 104],
          [151, 78],
        ]}
      />
      <rect x="28" y="28" width="76" height="104" className={styles.choice} />
      <path d="M28 44v-16h16M88 28h16v16M104 116v16h-16M44 132h-16v-16" className={styles.stroke} />
    </>
  ),
};

export default Sheet;
