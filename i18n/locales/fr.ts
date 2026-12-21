import type { Translation } from './en';

const fr: Translation = {
  app: {
    name: 'MawjaFlow',
    tagline: 'Gestion de stock par NFC pour les petites entreprises',
  },
  home: {
    phaseTitle: 'Phase 0 — squelette du projet',
    phaseBody:
      "L'application démarre, la structure des dossiers est en place et l'i18n est branché. Aucune fonctionnalité métier pour l'instant.",
    openNfcCheck: 'Vérifier la prise en charge NFC',
  },
  nfc: {
    title: 'Prise en charge NFC',
    subtitle: 'Lit la capacité NFC de cet appareil.',
    checking: 'Vérification du NFC…',
    supported: 'NFC est pris en charge et activé',
    unsupported: "Cet appareil n'a pas de matériel NFC",
    disabled: 'Matériel NFC détecté, mais NFC est désactivé',
    error: "Impossible de lire l'état NFC",
    checkAgain: 'Vérifier à nouveau',
    androidNote: 'Sur Android, activez NFC dans les réglages rapides si elle est désactivée.',
    iosNote:
      "Sur iPhone, le NFC fonctionne en arrière-plan ; l'écriture d'une étiquette nécessite une session active.",
    devBuildNote:
      'react-native-nfc-manager est du code natif : utilisez un development build, Expo Go ne fonctionnera pas.',
    tagPayloadTitle: "Contenu de l'étiquette",
    tagPayloadBody:
      "Seul un identifiant court est écrit sur l'étiquette. Toutes les données produits restent dans la base de données.",
  },
  env: {
    title: 'Environnement',
    configured: 'Supabase est configuré',
    missing: "Supabase n'est pas encore configuré",
    missingKeys: 'Clés manquantes : {{keys}}',
    hint: 'Copiez .env.example vers .env, puis redémarrez le serveur de développement.',
  },
  language: {
    label: 'Langue',
  },
  common: {
    retry: 'Réessayer',
    ok: 'OK',
  },
};

export default fr;
