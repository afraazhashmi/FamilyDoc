import LegalPage, { Section } from '@/components/legal-page'

export const metadata = {
  title: 'Privacy Policy — FamilyDoc',
  description: 'How FamilyDoc handles your medical documents and personal data.',
}

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy" updated="5 September 2026">
      <p>
        FamilyDoc is a student project built as a final-year B.Tech engineering
        submission. It stores medical documents you upload and makes them
        searchable. This page describes exactly what it collects and where that
        data goes.
      </p>

      <Section heading="What we collect">
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <strong>Account details</strong> — your email address, and your name
            and profile picture if you sign in with Google.
          </li>
          <li>
            <strong>Patient records</strong> — the names and relationships you
            enter for the people whose documents you manage.
          </li>
          <li>
            <strong>Documents</strong> — the prescription and report files you
            upload, the text extracted from them, and the structured medical
            fields derived from that text.
          </li>
        </ul>
      </Section>

      <Section heading="How your documents are processed">
        <p>
          When you upload a document, its contents are sent to{' '}
          <a href="https://groq.com" className="font-medium text-brand-800 underline underline-offset-2 hover:text-brand-900 dark:text-brand-300 dark:hover:text-brand-200">Groq</a>,
          which runs a language model to read the document and extract structured
          fields such as medications, tests and diagnoses. Groq processes the
          content to return that result.
        </p>
        <p>
          The text is then converted into a numerical representation (an
          embedding) so the app can answer searches by meaning rather than exact
          words. This step runs on our own server &mdash; your document text is
          not sent to a third party for it.
        </p>
      </Section>

      <Section heading="Where your data is stored">
        <p>
          Records and uploaded files are stored with{' '}
          <a href="https://supabase.com" className="font-medium text-brand-800 underline underline-offset-2 hover:text-brand-900 dark:text-brand-300 dark:hover:text-brand-200">Supabase</a>{' '}
          (Postgres and object storage). Database row-level security policies
          restrict every record to the account that created it, and uploaded
          files live in a private bucket that is not publicly readable.
        </p>
      </Section>

      <Section heading="What we do not do">
        <ul className="list-disc pl-5 space-y-1.5">
          <li>We do not sell your data or share it for advertising.</li>
          <li>We do not share your records with other users.</li>
          <li>
            We do not use your medical documents to train any machine learning
            model.
          </li>
        </ul>
      </Section>

      <Section heading="Google sign-in">
        <p>
          If you sign in with Google, we receive your email address, name and
          profile picture. We request no other Google account access, and we
          never read your Gmail, Drive or contacts.
        </p>
      </Section>

      <Section heading="Deleting your data">
        <p>
          You can delete individual documents and patients from within the app.
          To delete your account and everything attached to it, email the address
          below and it will be removed.
        </p>
      </Section>

      <Section heading="An honest limitation">
        <p>
          This is an academic project, not a certified medical records system. It
          has not been audited, and it is not HIPAA or DISHA compliant. Please
          do not rely on it as the only copy of medical information that matters
          to you, and keep your original documents.
        </p>
      </Section>

      <Section heading="Contact">
        <p>
          Questions about this policy:{' '}
          <a href="mailto:afraazprojects@gmail.com" className="font-medium text-brand-800 underline underline-offset-2 hover:text-brand-900 dark:text-brand-300 dark:hover:text-brand-200">
            afraazprojects@gmail.com
          </a>
        </p>
      </Section>
    </LegalPage>
  )
}
