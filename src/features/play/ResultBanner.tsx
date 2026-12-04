import { Button } from '@/components/ui';
import type { GameResult, Termination } from '@/types';
import { t } from '@/i18n';
import { IconRefresh, IconReview } from '@/components/icons';

export function ResultBanner({
  result,
  termination,
  onRematch,
  onReview,
  reviewDisabled,
}: {
  result: GameResult;
  termination: Termination;
  onRematch: () => void;
  onReview: () => void;
  reviewDisabled?: boolean;
}) {
  const tr = t();
  const title =
    result === '1-0'
      ? tr.result.whiteWins
      : result === '0-1'
        ? tr.result.blackWins
        : tr.result.draw;
  const reason = terminationLabel(termination, tr);

  return (
    <div className="rounded-md border border-border bg-surface-2 p-4 text-center animate-slide-up">
      <p className="text-lg font-bold text-fg">{title}</p>
      <p className="mt-0.5 text-sm text-fg-muted">{reason}</p>
      <div className="mt-3 flex justify-center gap-2">
        <Button variant="primary" leftIcon={<IconRefresh size={16} />} onClick={onRematch}>
          {tr.common.newGame}
        </Button>
        <Button variant="outline" leftIcon={<IconReview size={16} />} onClick={onReview} disabled={reviewDisabled}>
          {tr.nav.review}
        </Button>
      </div>
    </div>
  );
}

function terminationLabel(term: Termination, tr: ReturnType<typeof t>): string {
  switch (term) {
    case 'checkmate':
      return tr.result.checkmate;
    case 'stalemate':
      return tr.result.stalemate;
    case 'repetition':
      return tr.result.repetition;
    case 'fifty_move':
      return tr.result.fiftyMove;
    case 'insufficient':
      return tr.result.insufficient;
    case 'timeout':
      return tr.result.timeout;
    case 'resignation':
      return tr.result.resignation;
    case 'agreement':
      return tr.result.agreement;
    default:
      return '';
  }
}
