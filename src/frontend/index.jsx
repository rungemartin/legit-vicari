// Projektseite der App (US-21).
//
// Das Grundgerüst: eine installierbare Seite, die im Projekt erscheint und
// belegt, dass die Verdrahtung steht, also Frontend über die Bridge zum
// Resolver und von dort an den mitgelieferten Datensatz.
//
// Bewusst noch keine Risiko-Matrix und keine Detailansicht. Die kommen in
// US-22 und US-23, sobald die Berechnung über den geplanten Lauf (US-26) in
// den Speicher schreibt (US-27).
//
// Die Oberfläche ist englisch, weil die App im Marketplace und vor den Judges
// englisch auftritt. Kommentare bleiben deutsch wie im übrigen Code.
import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Inline,
  Lozenge,
  SectionMessage,
  Spinner,
  Stack,
  Text,
} from '@forge/react';
import { invoke } from '@forge/bridge';

// Aus '2025-12-01T00:00:00.000Z' wird '2025-12-01'.
const asDate = (iso) => String(iso).slice(0, 10);

const App = () => {
  const [status, setStatus] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    invoke('getAppStatus')
      .then(setStatus)
      .catch((cause) => setError(String(cause)));
  }, []);

  if (error) {
    return (
      <SectionMessage appearance="error" title="The app could not load its status">
        <Text>{error}</Text>
      </SectionMessage>
    );
  }

  if (!status) {
    return <Spinner size="medium" label="Loading" />;
  }

  return (
    <Stack space="space.200">
      {/* Keine Überschrift mit dem Modultitel: Jira rendert ihn bereits als
          Seitenkopf, eine zweite im Seiteninhalt stünde doppelt da. */}
      <Text color="color.text.subtle">
        Vicari finds the service processes that depend on a single person, before that person goes on
        leave, changes teams or quits.
      </Text>

      <SectionMessage appearance="information" title="No scores have been computed yet">
        <Text>
          The scoring engine is in place, but nothing has run against this project. The scheduled
          computation and the risk matrix are still being built.
        </Text>
      </SectionMessage>

      <Stack space="space.100">
        <Text weight="bold">Bundled demo dataset</Text>
        <Inline space="space.100" alignBlock="center">
          <Lozenge appearance="success">Available</Lozenge>
          <Text>
            {status.demo.processCount} processes, {asDate(status.demo.window.from)} to{' '}
            {asDate(status.demo.window.to)}
          </Text>
        </Inline>
        <Text color="color.text.subtlest">
          The dataset ships inside the app, so demo mode works on a fresh site with no history of
          its own.
        </Text>
      </Stack>
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
