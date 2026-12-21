import type { Translation } from './en';

const fr: Translation = {
  app: {
    name: 'MawjaFlow',
    tagline: 'Gestion de stock par NFC pour les petites entreprises',
  },
  home: {
    title: 'Accueil',
    welcomeTitle: 'Votre entreprise est prête',
    welcomeBody:
      "Le catalogue, les lots et les étiquettes arrivent dans les prochaines phases. Pour l'instant cet écran affiche l'entreprise avec laquelle vous travaillez.",
    business: 'Entreprise',
    signedInAs: 'Connecté en tant que',
    role: 'Rôle',
    roleOwner: 'Propriétaire',
    roleStaff: 'Employé',
    openNfcCheck: 'Vérifier la prise en charge NFC',
  },
  onboarding: {
    title: 'Votre entreprise',
    subtitle: "Créez l'entreprise qui accueillera vos produits, votre stock et vos étiquettes.",
    nameLabel: "Nom de l'entreprise",
    namePlaceholder: 'Épicerie Le Palmier',
    slugLabel: 'Identifiant court (facultatif)',
    slugPlaceholder: 'epicerie-le-palmier',
    slugHint: 'Utilisé dans les liens des étiquettes. Minuscules, chiffres et tirets uniquement.',
    createButton: "Créer l'entreprise",
    yourBusinesses: 'Vos entreprises',
    noBusinesses: 'Aucune entreprise pour le moment.',
    continueButton: 'Continuer',
    select: 'Choisir',
    selected: 'Choisie',
    emptyName: "Veuillez saisir le nom de l'entreprise.",
    createError: "L'entreprise n'a pas pu être créée.",
    loadError: "Les entreprises n'ont pas pu être chargées.",
    notConfigured: 'Supabase n’est pas configuré. Vérifiez votre fichier .env.',
  },
  auth: {
    signIn: 'Se connecter',
    signUp: 'Créer un compte',
    email: 'E-mail',
    password: 'Mot de passe',
    signInSubtitle: 'Connectez-vous pour gérer votre stock.',
    signUpTitle: 'Créer un compte',
    signUpSubtitle: 'Quelques informations et votre entreprise est prête.',
    noAccount: 'Pas encore de compte ? Créez-en un',
    hasAccount: 'Vous avez déjà un compte ? Connectez-vous',
    checkEmailTitle: 'Consultez votre boîte mail',
    checkEmailBody:
      'Nous vous avons envoyé un lien de confirmation. Ouvrez-le pour activer votre compte.',
    errors: {
      invalidCredentials: 'E-mail ou mot de passe incorrect.',
      emailNotConfirmed: 'Cet e-mail n’est pas encore confirmé.',
      emailTaken: 'Cet e-mail est déjà enregistré.',
      tooManyAttempts: 'Trop de tentatives. Patientez un instant.',
      weakPassword: 'Le mot de passe est trop faible (6 caractères minimum).',
      unknown: 'Une erreur est survenue. Veuillez réessayer.',
      notConfigured: 'Supabase n’est pas configuré. Vérifiez votre fichier .env.',
    },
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
    loading: 'Chargement…',
    signOut: 'Se déconnecter',
  },
};

export default fr;
