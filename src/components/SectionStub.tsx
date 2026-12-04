import { PageHeader, PageBody } from './PageHeader';
import { EmptyState } from './ui';

/**
 * Temporary placeholder for sections still under construction in later
 * milestones. Replaced by the real feature screen as each milestone lands.
 */
export function SectionStub({
  title,
  subtitle,
  note,
}: {
  title: string;
  subtitle?: string;
  note: string;
}) {
  return (
    <>
      <PageHeader title={title} subtitle={subtitle} />
      <PageBody>
        <EmptyState title={title} description={note} />
      </PageBody>
    </>
  );
}
