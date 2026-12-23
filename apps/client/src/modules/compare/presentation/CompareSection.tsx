////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Button, Text } from '@mantine/core';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { runCommand, Section } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////////////??

/** The way to the comparison for whoever does not look for it by name. */
export default function CompareSection() {
  return (
    <Section title="Compare">
      <Text size="xs" c="var(--pdf-text-2)">
        See what is different between this document and another version of it. The other PDF is only read, and not kept.
      </Text>
      <Button size="xs" variant="default" onClick={() => runCommand('compare')}>
        Compare with another PDF…
      </Button>
    </Section>
  );
}
