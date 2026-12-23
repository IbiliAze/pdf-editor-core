////////////////////////////////////////////////////////////////////////////////??PACKAGES
import type { ReactNode } from 'react';
////////////////////////////////////////////////////////////////////////////////////?UTILS
import { COMPANY, LEGAL_LAST_UPDATED, LEGAL_LAST_UPDATED_ISO } from '../legal';
import { SITE_NAME } from '../site';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import ReadingPage from './ReadingPage';
////////////////////////////////////////////////////////////////////////////////////////??

export const EmailLink = () => <a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a>;

/** The frame of a legal page: the day it last changed at the top, and who stands behind it at the end. */
const LegalPage = ({ title, children }: { title: string; children: ReactNode }) => (
  <ReadingPage
    title={title}
    under={
      <>
        Last updated: <time dateTime={LEGAL_LAST_UPDATED_ISO}>{LEGAL_LAST_UPDATED}</time>
      </>
    }
  >
    {children}
    <p>
      {SITE_NAME} is provided by {COMPANY.name}, trading as {COMPANY.tradingName}, {COMPANY.location}. Registered in {COMPANY.registeredIn}, company number{' '}
      {COMPANY.companyNumber}. Registered office: {COMPANY.registeredOffice}. VAT number {COMPANY.vatNumber}. ICO registration {COMPANY.icoNumber}.{' '}
      <EmailLink />
    </p>
  </ReadingPage>
);

export default LegalPage;
