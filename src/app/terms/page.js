import LegalPage, { Section } from '@/components/legal-page'

export const metadata = {
  title: 'Terms of Service — FamilyDoc',
  description: 'The terms that apply to your use of FamilyDoc.',
}

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Service" updated="5 September 2026">
      <p>
        By using FamilyDoc you agree to these terms. FamilyDoc is a student
        project built as a final-year B.Tech engineering submission, offered free
        of charge and without warranty.
      </p>

      <Section heading="Not medical advice">
        <p>
          FamilyDoc organises and searches documents you already have. It does
          not diagnose, prescribe, or give medical advice. Information extracted
          from your documents is produced automatically by a language model and{' '}
          <strong>may be incomplete or wrong</strong>. Always check the original
          document, and consult a qualified doctor for any medical decision.
        </p>
      </Section>

      <Section heading="Your responsibilities">
        <ul className="list-disc pl-5 space-y-1.5">
          <li>Keep your login credentials to yourself.</li>
          <li>
            Only upload documents you have the right to upload &mdash; your own,
            or those of family members who are happy for you to manage them.
          </li>
          <li>Do not attempt to access other users&rsquo; records.</li>
          <li>Keep your own copies of any document that matters to you.</li>
        </ul>
      </Section>

      <Section heading="Availability">
        <p>
          The service runs on free hosting tiers and may be slow, interrupted, or
          taken offline without notice. No uptime is promised, and data may be
          reset while the project is under active development.
        </p>
      </Section>

      <Section heading="Liability">
        <p>
          FamilyDoc is provided &ldquo;as is&rdquo;. To the extent permitted by
          law, the author is not liable for any loss arising from use of the
          service, including loss of data or decisions made on the basis of
          extracted information.
        </p>
      </Section>

      <Section heading="Changes">
        <p>
          These terms may change as the project develops. The date at the top of
          this page shows when it was last revised.
        </p>
      </Section>

      <Section heading="Contact">
        <p>
          Questions:{' '}
          <a href="mailto:afraazprojects@gmail.com" className="font-medium text-brand-800 underline underline-offset-2 hover:text-brand-900 dark:text-brand-300 dark:hover:text-brand-200">
            afraazprojects@gmail.com
          </a>
        </p>
      </Section>
    </LegalPage>
  )
}
