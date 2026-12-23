////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { IconArrowsExchange, IconEdit, IconForms, IconLayersSubtract, IconMessage, IconSignature, IconStack, IconTextScan2 } from '@eightmile/icons/static';
import { HANDOVER } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////////?UTILS
import { LANDINGS, type Landing as LandingWords } from '../content/landings';
import { landingJsonLd } from '../seo';
import { editorUrl } from '../site';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import styles from './Landing.module.css';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import Card from './Card';
import DropZone from './DropZone';
import PageLink from './PageLink';
import { IconRedact } from './icons';
import JsonLd from './JsonLd';
import Report from './Report';
import Sheet from './Sheet';
////////////////////////////////////////////////////////////////////////////////////////??

/** The home page and the page for each task: what it is, a place to begin, how it goes, questions, and the way on. */
const Landing = ({ landing }: { landing: LandingWords }) => (
  <>
    {landingJsonLd(landing).map((data, at) => (
      <JsonLd key={at} data={data} />
    ))}
    <div className={`container ${styles.hero}`}>
      <div>
        <h1 className={styles.heading}>{landing.heading}</h1>
        <p className={styles.intro}>{landing.intro}</p>
      </div>
      <DropZone title={landing.opening} editor={editorUrl(landing.task)} editorWithFile={editorUrl(landing.task, { withFile: true })} handover={HANDOVER}>
        <Sheet task={landing.task} />
      </DropZone>
    </div>
    <div className="container">
      {landing.task ? <Steps steps={landing.points} /> : <Features features={landing.points} />}
      <Questions questions={landing.questions} />
      <Others landing={landing} />
    </div>
  </>
);

/** In the order of the features in `landings.ts`. */
const FEATURE_ICONS = [IconEdit, IconForms, IconSignature, IconRedact, IconLayersSubtract, IconStack, IconTextScan2, IconArrowsExchange, IconMessage];

const Features = ({ features }: { features: readonly string[] }) => (
  <Card className={styles.points}>
    <ul className={styles.features}>
      {FEATURE_ICONS.map((Icon, at) => (
        <li key={at} className={styles.point}>
          <span className={styles.icon}>
            <Icon size={20} aria-hidden />
          </span>
          <span>{features[at]}</span>
        </li>
      ))}
    </ul>
  </Card>
);

const Steps = ({ steps }: { steps: readonly string[] }) => (
  <section>
    <h2 className={styles.title}>How it works</h2>
    <Card className={styles.points}>
      <ol className={styles.steps}>
        {steps.map((step, at) => (
          <li key={step} className={styles.point}>
            <span className={styles.number} aria-hidden="true">
              {at + 1}
            </span>
            <span>{step}</span>
          </li>
        ))}
      </ol>
    </Card>
  </section>
);

const Questions = ({ questions }: { questions: LandingWords['questions'] }) => (
  <section>
    <h2 className={styles.title}>Questions</h2>
    <Card className={styles.questions}>
      {questions.map(({ question, answer }) => (
        <details key={question} className={styles.question}>
          <summary className={styles.asked}>{question}</summary>
          <p className={styles.answer}>{answer}</p>
        </details>
      ))}
    </Card>
    <div className={styles.help}>
      <Report lead="Not answered here, or not working?" />
    </div>
  </section>
);

const Others = ({ landing }: { landing: LandingWords }) => (
  <section>
    <h2 className={styles.title}>{landing.task ? 'More you can do' : 'By task'}</h2>
    <ul className={styles.others}>
      {LANDINGS.filter(({ path }) => path !== landing.path).map(({ path, label, task }) => (
        <li key={path}>
          <PageLink href={path} className={styles.other}>
            <Sheet task={task} small />
            {label}
          </PageLink>
        </li>
      ))}
    </ul>
  </section>
);

export default Landing;
