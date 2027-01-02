import { Body, Heading, Muted, Screen, Surface, T, TopLine } from '../../ui/kit';

/** Groups need the server (Phase 2). Until then, the PRD's no-groups state, honestly labelled. */
export default function Groups() {
  return (
    <Screen>
      <TopLine left="Groups" />
      <T w={700} size={38} accessibilityRole="header" style={{ marginTop: 26, lineHeight: 42 }}>Discipline holds better with witnesses.</T>
      <Body size={16} style={{ marginTop: 14 }}>
        Private circles of up to 12 friends, scored only on what you share. Nobody sees your personal commitments.
      </Body>
      <Surface kind="panel" style={{ marginTop: 28, paddingBottom: 22 }}>
        <Heading style={{ marginTop: 20, marginBottom: 6 }}>Not switched on yet</Heading>
        <Body>Friends and groups need Tendo's servers to keep everyone in sync. They turn on with account sync in the next build.</Body>
      </Surface>
      <Muted style={{ marginTop: 16 }}>Free includes two groups. Your personal score never enters a group score.</Muted>
    </Screen>
  );
}
