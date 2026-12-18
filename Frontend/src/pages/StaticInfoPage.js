import { Link } from 'react-router-dom';
import FullPageHeader from '../components/FullPageHeader';

const pageCopy = {
  support: {
    eyebrow: 'We’re happy to help',
    title: 'Get in touch',
    body: 'For questions about finding work, posting a job, or using PartTimeJobs, send our small team a note.',
    action: 'Email support',
    href: 'mailto:hello@parttimejobs.example',
  },
  terms: {
    eyebrow: 'The basics',
    title: 'Terms of service',
    body: 'Be clear about the work, treat one another with respect, and agree on expectations before getting started. This sample page is a placeholder for the project’s final terms.',
  },
  privacy: {
    eyebrow: 'Your information',
    title: 'Privacy policy',
    body: 'Your profile and job activity should only be used to help people find and complete work. This sample page is a placeholder for the project’s final privacy policy.',
  },
  'not-found': {
    eyebrow: 'Page not found',
    title: 'This page wandered off',
    body: 'The link may be out of date. Head back to the open jobs and find your way from there.',
  },
};

export default function StaticInfoPage({ page }) {
  const copy = pageCopy[page] || pageCopy['not-found'];

  return (
    <main className="focused-page">
      <FullPageHeader title={copy.title} />
      <section className="focused-content static-info-page">
        <span className="eyebrow eyebrow--muted">{copy.eyebrow}</span>
        <h1>{copy.title}</h1>
        <p>{copy.body}</p>
        {copy.action ? (
          <a className="button button--primary" href={copy.href}>{copy.action}</a>
        ) : (
          <Link className="button button--primary" to="/">Back to open jobs</Link>
        )}
      </section>
    </main>
  );
}
