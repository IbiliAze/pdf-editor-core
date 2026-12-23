////////////////////////////////////////////////////////////////////////////////??PACKAGES
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
////////////////////////////////////////////////////////////////////////////////////?UTILS
import { TASK_LANDINGS, type Landing as LandingWords } from '../../src/content/landings';
import { landingMetadata } from '../../src/seo';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import Landing from '../../src/components/Landing';
////////////////////////////////////////////////////////////////////////////////////////??

/** The page of each task, at its path in the contracts. They are all made when the site is built, and no other is. */
export const dynamicParams = false;

export const generateStaticParams = () => TASK_LANDINGS.map(({ path }) => ({ task: path.slice(1) }));

interface TaskPageProps {
  params: Promise<{ task: string }>;
}

const landingAt = async ({ params }: TaskPageProps): Promise<LandingWords> => {
  const { task } = await params;
  return TASK_LANDINGS.find(({ path }) => path === `/${task}`) ?? notFound();
};

export const generateMetadata = async (props: TaskPageProps): Promise<Metadata> => landingMetadata(await landingAt(props));

const TaskPage = async (props: TaskPageProps) => <Landing landing={await landingAt(props)} />;

export default TaskPage;
