import { PageHeader, PageBody } from '@/components/PageHeader';
import { Button } from '@/components/ui';
import { useGameStore } from './gameStore';
import { PlaySetup } from './PlaySetup';
import { GameView } from './GameView';
import { IconPlus } from '@/components/icons';
import { useProfileStore } from '@/stores/profileStore';
import { t } from '@/i18n';

export function PlayPage() {
  const tr = t();
  const phase = useGameStore((s) => s.phase);
  const configureAndStart = useGameStore((s) => s.configureAndStart);
  const newGame = useGameStore((s) => s.newGame);
  const refreshStats = useProfileStore((s) => s.refreshStats);

  // Refresh stats when a game finishes and is persisted.
  const savedGameId = useGameStore((s) => s.savedGameId);
  if (savedGameId) void refreshStats();

  return (
    <>
      <PageHeader
        title={tr.nav.play}
        subtitle={phase === 'setup' ? tr.play.subtitle : undefined}
        actions={
          phase !== 'setup' ? (
            <Button variant="outline" size="sm" leftIcon={<IconPlus size={16} />} onClick={newGame}>
              {tr.common.newGame}
            </Button>
          ) : undefined
        }
      />
      <PageBody>
        {phase === 'setup' ? (
          <PlaySetup onStart={(config) => void configureAndStart(config)} />
        ) : (
          <GameView />
        )}
      </PageBody>
    </>
  );
}
