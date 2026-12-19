import type {
  AlgorithmEvent,
  AlgorithmEventMetadata,
  AlgorithmEventType,
  AlgorithmUserStats,
  ContentIntelligenceReport,
  ContentMediaAnalysisStatus,
  ContentMediaModalityReport,
  ContentQualityBreakdown,
  ContentSignal,
  InterestCategoryDefinition,
  InterestTopicId,
  TextTopicAnalysisResult,
  TextTopicMatchDetail,
  UserInterestProfile
} from '../../types/algorithm';
import type { Capsule, GroupPost } from '../../types';

export const ALGORITHM_DECAY_VERSION = 2;
export const INTEREST_HALF_LIFE_DAYS = 14;
export const MAX_TRACKED_TOPICS = 40;
export const MAX_TOP_TOPICS = 20;
export const MAX_AFFINITY_AUTHORS = 60;
export const MAX_AFFINITY_CIRCLES = 40;
export const MAX_METADATA_KEYS = 12;

export const VALID_ALGORITHM_EVENT_TYPES: readonly AlgorithmEventType[] = [
  'post_view',
  'post_like',
  'post_comment',
  'post_share',
  'post_save',
  'post_hide',
  'post_report',
  'video_view',
  'video_completion',
  'profile_visit',
  'user_follow',
  'circle_join',
  'search'
] as const;

export const FORBIDDEN_METADATA_KEYS = new Set<string>([
  'password',
  'motdepasse',
  'motDePasse',
  'email',
  'e-mail',
  'phone',
  'telephone',
  'tel',
  'token',
  'idtoken',
  'secret',
  'messagecontent',
  'messageContent',
  'messagebody',
  'dmcontent',
  'conversationid',
  'privatemessage',
  'privateMessage',
  'address',
  'adresse',
  'ssn',
  'passwordhash',
  'apikey'
]);

/**
 * Hybrid Facebook + TikTok interaction weights:
 * - Video completion & deep advocacy (share, save) weigh highest
 * - Passive view provides gentle signal
 * - Hide / Report apply negative interest penalties
 */
export const EVENT_INTEREST_WEIGHTS: Record<AlgorithmEventType, number> = {
  video_completion: 6.0,
  post_share: 5.0,
  post_save: 4.5,
  user_follow: 4.0,
  circle_join: 3.5,
  post_comment: 3.0,
  post_like: 2.0,
  search: 1.8,
  profile_visit: 1.2,
  video_view: 1.0,
  post_view: 0.5,
  post_hide: -4.5,
  post_report: -6.0
};

/**
 * 25 generalist categories + 2 preserved legacy-compatible categories (medecine, langues)
 * so existing Firebase profiles and historical data remain 100% functional while ZAURE
 * serves every adult audience and profession.
 */
export const CORE_INTEREST_CATEGORIES: InterestCategoryDefinition[] = [
  {
    id: 'divertissement',
    label: 'Divertissement et humour',
    keywords: [
      'divertissement', 'humour', 'blague', 'meme', 'memes', 'drole', 'trop drole', 'comedie',
      'sketch', 'parodie', 'insolite', 'buzz', 'rire', 'fou rire', 'fous rires', 'mourir de rire',
      'rigoler', 'hilarant', 'marrant', 'gag', 'standup', 'stand-up', 'prank', 'ambiance', 'show',
      'tele realite', 'tendance', 'viral', 'lol', 'mdr', 'ptdr', 'fun', 'comic', 'humoriste',
      'animation soiree'
    ],
    categoryAliases: ['divertissement', 'humour', 'comedie', 'entertainment', 'buzz', 'fun'],
    adjacentTopics: ['musique', 'cinema', 'gaming', 'vie_quotidienne', 'societe']
  },
  {
    id: 'sport',
    label: 'Sport et football',
    keywords: [
      'sport', 'sports', 'football', 'foot', 'match', 'matchs', 'ligue', 'champions league',
      'championnat', 'coupe', 'mondial', 'can', 'afcon', 'mena', 'ballon', 'stade', 'equipe',
      'joueur', 'buteur', 'gardien', 'penalty', 'entrainement', 'coach', 'arbitre', 'mercato',
      'premier league', 'liga', 'real madrid', 'barca', 'psg', 'basket', 'basketball', 'nba',
      'tennis', 'athletisme', 'lutte', 'boxe', 'fitness', 'musculation', 'running', 'marathon',
      'resume match', 'victoire', 'tactique', 'mi-temps', 'prolongation'
    ],
    categoryAliases: ['sport', 'sports', 'football', 'foot', 'football & sport', 'fitness'],
    adjacentTopics: ['sante', 'divertissement', 'actualites', 'gaming', 'automobile']
  },
  {
    id: 'musique',
    label: 'Musique et danse',
    keywords: [
      'musique', 'musiques', 'chanson', 'chansons', 'clip', 'album', 'ep', 'single', 'mixtape',
      'rap', 'hip hop', 'afrobeat', 'afrobeats', 'amapiano', 'mbalax', 'coupe decale', 'zouk',
      'concert', 'festival musique', 'dj', 'danse', 'choregraphie', 'guitare', 'piano', 'tam tam',
      'chant', 'chanteur', 'chanteuse', 'artiste', 'beat', 'melodie', 'playlist', 'studio',
      'acoustique', 'reggae', 'rnb', 'pop', 'track'
    ],
    categoryAliases: ['musique', 'danse', 'music', 'musique & danse', 'rap', 'afrobeats'],
    adjacentTopics: ['divertissement', 'culture', 'cinema', 'mode', 'art_photo']
  },
  {
    id: 'cinema',
    label: 'Cinéma et séries',
    keywords: [
      'cinema', 'film', 'films', 'serie', 'series', 'netflix', 'prime video', 'disney',
      'acteur', 'actrice', 'realisateur', 'bande annonce', 'trailer', 'episode', 'saison',
      'documentaire', 'anime', 'manga', 'nollywood', 'hollywood', 'bollywood', 'scenario',
      'box office', 'tournage', 'casting', 'critique film', 'court metrage', 'telefilm', 'spoiler'
    ],
    categoryAliases: ['cinema', 'films', 'series', 'cinema & series', 'movies'],
    adjacentTopics: ['divertissement', 'musique', 'culture', 'art_photo', 'gaming']
  },
  {
    id: 'culture',
    label: 'Culture et traditions',
    keywords: [
      'culturel', 'culturelle', 'culture generale', 'tradition', 'traditions', 'patrimoine',
      'histoire', 'festival', 'conte', 'proverbe', 'artisanat', 'musee', 'coutume', 'ceremonie',
      'folklore', 'griots', 'griot', 'identite', 'litterature', 'livre', 'roman', 'poesie',
      'lecture', 'ecrivain', 'baptême', 'tissage', 'poterie', 'theatre', 'exposition'
    ],
    categoryAliases: ['culture', 'traditions', 'patrimoine', 'histoire', 'culture & traditions', 'litterature'],
    adjacentTopics: ['langues', 'voyages', 'cuisine', 'musique', 'religion', 'art_photo']
  },
  {
    id: 'vie_quotidienne',
    label: 'Vie quotidienne',
    keywords: [
      'vie quotidienne', 'quotidien', 'quotidienne', 'astuce', 'astuces', 'conseil pratique',
      'maison', 'menage', 'routine', 'organisation', 'logement', 'loyer', 'quartier', 'ville',
      'transport', 'embouteillage', 'facture', 'electricite', 'bricolage', 'demenagement',
      'course au marche', 'depense', 'budget maison', 'week end', 'weekend', 'voisinage'
    ],
    categoryAliases: ['vie quotidienne', 'vie_quotidienne', 'quotidien', 'lifestyle', 'pratique'],
    adjacentTopics: ['famille', 'cuisine', 'societe', 'commerce', 'developpement_personnel']
  },
  {
    id: 'societe',
    label: 'Relations et société',
    keywords: [
      'societe', 'relation', 'relations', 'amitie', 'couple', 'amour', 'mariage', 'fiançailles',
      'communaute', 'solidarite', 'entraide', 'citoyennete', 'jeunesse', 'debat', 'respect',
      'vivre ensemble', 'temoignage', 'conseil relation', 'communication', 'benevolat',
      'association', 'egalite', 'droits humains', 'justice sociale', 'urbanisation'
    ],
    categoryAliases: ['societe', 'relations', 'relations & societe', 'communaute', 'social'],
    adjacentTopics: ['famille', 'actualites', 'vie_quotidienne', 'developpement_personnel', 'culture']
  },
  {
    id: 'actualites',
    label: 'Actualités et informations',
    keywords: [
      'actualite', 'actualites', 'actu', 'info', 'infos', 'information', 'breaking', 'news',
      'monde', 'afrique', 'niger', 'sahel', 'uemoa', 'cedeao', 'aes', 'politique', 'gouvernement',
      'election', 'sommet', 'communique', 'journal', 'presse', 'reportage', 'diplomatie',
      'international', 'alerte info', 'depeche', 'evenement public'
    ],
    categoryAliases: ['actualites', 'actualite', 'news', 'infos', 'monde', 'politique'],
    adjacentTopics: ['societe', 'commerce', 'entrepreneuriat', 'sport', 'environnement']
  },
  {
    id: 'entrepreneuriat',
    label: 'Business et entrepreneuriat',
    keywords: [
      'entrepreneuriat', 'entrepreneur', 'entreprendre', 'business', 'entreprise', 'startup',
      'startups', 'projet', 'fondateur', 'pme', 'pmi', 'pitch', 'levee de fonds', 'business plan',
      'leadership', 'management', 'freelance', 'auto entrepreneur', 'creation entreprise',
      'carriere', 'recrutement', 'cv', 'entretien', 'networking', 'partenariat', 'productivite pro'
    ],
    categoryAliases: ['entrepreneuriat', 'business', 'business & entrepreneuriat', 'startup', 'pro'],
    adjacentTopics: ['commerce', 'technologie', 'developpement_personnel', 'actualites', 'agriculture']
  },
  {
    id: 'commerce',
    label: 'Commerce et économie',
    keywords: [
      'commerce', 'commercial', 'annonce commerciale', 'economie', 'economique', 'marche', 'vente',
      'ventes', 'vente flash', 'achat', 'boutique', 'boutique en ligne', 'magasin', 'ecommerce',
      'e-commerce', 'client', 'clients', 'prix', 'tarif', 'promotion', 'promo', 'solde', 'soldes',
      'reduction', 'offre speciale', 'livraison', 'commander', 'commande', 'stock disponible',
      'catalogue', 'negoce', 'import', 'export', 'grossiste', 'fournisseur', 'finance',
      'investissement', 'epargne', 'banque', 'mobile money', 'tontine', 'comptabilite',
      'fiscalite', 'crypto', 'trading', 'inflation', 'cfa', 'fcfa', 'devise'
    ],
    categoryAliases: ['commerce', 'economie', 'finance', 'commerce & economie', 'ventes', 'trading'],
    adjacentTopics: ['entrepreneuriat', 'actualites', 'technologie', 'agriculture', 'vie_quotidienne']
  },
  {
    id: 'technologie',
    label: 'Technologie et innovation',
    keywords: [
      'technologie', 'technologies', 'tech', 'ia', 'intelligence artificielle', 'informatique',
      'ordinateur', 'pc', 'smartphone', 'android', 'iphone', 'ios', 'application', 'appli', 'app',
      'logiciel', 'programmation', 'developpeur', 'dev', 'coding', 'python', 'javascript',
      'typescript', 'react', 'web', 'cloud', 'cybersecurite', 'reseau', 'wifi', 'fibre',
      'numerique', 'digital', 'innovation', 'gadget', 'robot', 'data', 'electronique'
    ],
    categoryAliases: ['technologie', 'tech', 'informatique', 'digital', 'ia', 'innovation'],
    adjacentTopics: ['science', 'entrepreneuriat', 'gaming', 'automobile', 'education']
  },
  {
    id: 'education',
    label: 'Éducation et apprentissage',
    keywords: [
      'education', 'apprentissage', 'apprendre', 'etude', 'etudes', 'etudiant', 'etudiants',
      'universite', 'ecole', 'college', 'lycee', 'bac', 'baccalaureat', 'licence', 'master',
      'doctorat', 'cours', 'lecon', 'revision', 'examen', 'concours', 'formation', 'certification',
      'pedagogie', 'bourse', 'mentorat', 'diplome', 'enseignant', 'professeur', 'tuto',
      'tutoriel', 'methode etude', 'karatu'
    ],
    categoryAliases: ['education', 'etudes', 'formation', 'apprentissage', 'universite', 'ecole'],
    adjacentTopics: ['science', 'langues', 'technologie', 'developpement_personnel', 'culture']
  },
  {
    id: 'sante',
    label: 'Santé et bien-être',
    keywords: [
      'sante', 'bien-etre', 'bien etre', 'hygiene', 'nutrition', 'alimentation saine', 'sommeil',
      'prevention', 'hopital', 'centre de sante', 'vaccin', 'vaccination', 'paludisme',
      'secourisme', 'premiers secours', 'sante mentale', 'stress', 'anxiete', 'hydratation',
      'vitamine', 'immunite', 'sport sante', 'regime', 'lafiya', 'maternelle'
    ],
    categoryAliases: ['sante', 'santé', 'bien-etre', 'sante & bien-etre', 'health', 'nutrition'],
    adjacentTopics: ['medecine', 'sport', 'cuisine', 'famille', 'environnement']
  },
  {
    id: 'religion',
    label: 'Religion et spiritualité',
    keywords: [
      'religion', 'spiritualite', 'spirituel', 'foi', 'priere', 'prier', 'islam', 'coran',
      'mosquee', 'imam', 'ramadan', 'jeune', 'tabaski', 'aid', 'eid', 'hadith', 'sunna',
      'christianisme', 'bible', 'eglise', 'pasteur', 'evangile', 'noel', 'paques', 'meditation',
      'invocation', 'dua', 'aumone', 'zakat', 'pardon', 'sagesse spirituelle', 'bene'
    ],
    categoryAliases: ['religion', 'spiritualite', 'foi', 'religion & spiritualite'],
    adjacentTopics: ['culture', 'societe', 'famille', 'developpement_personnel']
  },
  {
    id: 'voyages',
    label: 'Voyages et découvertes',
    keywords: [
      'voyage', 'voyages', 'voyager', 'tourisme', 'decouverte', 'destination', 'avion', 'vol',
      'aeroport', 'hotel', 'road trip', 'aventure', 'excursion', 'plage', 'desert', 'sahara',
      'agadez', 'montagne', 'randonnee', 'paysage', 'frontiere', 'passeport', 'visa', 'bagage',
      'vacances', 'safari', 'sejour', 'itineraire', 'expat', 'diaspora'
    ],
    categoryAliases: ['voyages', 'voyage', 'tourisme', 'decouverte', 'voyages & decouvertes'],
    adjacentTopics: ['culture', 'cuisine', 'art_photo', 'environnement', 'automobile']
  },
  {
    id: 'cuisine',
    label: 'Cuisine et gastronomie',
    keywords: [
      'cuisine', 'cuisiner', 'recette', 'recettes', 'gastronomie', 'plat', 'plats', 'repas',
      'chef', 'restaurant', 'epice', 'epices', 'cuisson', 'four', 'patisserie', 'gateau',
      'dessert', 'street food', 'thieboudienne', 'thieb', 'yassa', 'dambou', 'kilichi',
      'couscous', 'sauce', 'grillade', 'poulet', 'poisson', 'jus naturel', 'bissap', 'gingembre',
      'petit dejeuner', 'diner'
    ],
    categoryAliases: ['cuisine', 'gastronomie', 'recettes', 'food', 'cuisine & gastronomie'],
    adjacentTopics: ['culture', 'vie_quotidienne', 'sante', 'famille', 'agriculture']
  },
  {
    id: 'mode',
    label: 'Mode et beauté',
    keywords: [
      'mode', 'beaute', 'style', 'vetement', 'vetements', 'tenue', 'robe', 'boubou', 'bazin',
      'pagne', 'tissu', 'wax', 'couture', 'tailleur', 'styliste', 'coiffure', 'tresse', 'barber',
      'maquillage', 'makeup', 'soin peau', 'skincare', 'parfum', 'chaussure', 'sneakers',
      'sac a main', 'bijou', 'bijoux', 'look', 'tendance mode', 'mannequin', 'cosmetique'
    ],
    categoryAliases: ['mode', 'beaute', 'fashion', 'style', 'mode & beaute'],
    adjacentTopics: ['art_photo', 'musique', 'culture', 'commerce', 'vie_quotidienne']
  },
  {
    id: 'art_photo',
    label: 'Photographie et création artistique',
    keywords: [
      'photo', 'photos', 'photographie', 'photographe', 'appareil photo', 'objectif', 'portrait',
      'creation artistique', 'dessin', 'peinture', 'illustration', 'design', 'graphisme',
      'graphiste', 'logo', 'affiche', 'montage video', 'retouche', 'camera', 'visuel',
      'galerie', 'calligraphie', 'sculpture', 'croquis', 'aquarelle', 'art contemporain'
    ],
    categoryAliases: ['art', 'photographie', 'art & photo', 'art_photo', 'design', 'creation artistique'],
    adjacentTopics: ['culture', 'cinema', 'mode', 'voyages', 'musique']
  },
  {
    id: 'agriculture',
    label: 'Agriculture et élevage',
    keywords: [
      'agriculture', 'agricole', 'agronomie', 'agronome', 'elevage', 'eleveur', 'betail',
      'ferme', 'fermier', 'recolte', 'semence', 'semences', 'irrigation', 'goutte a goutte',
      'engrais', 'compost', 'fertilite du sol', 'mil', 'sorgho', 'niebe', 'mais', 'riz',
      'oignon', 'tomate', 'maraichage', 'agroecologie', 'pluie', 'troupeau', 'volaille',
      'pisciculture', 'apiculture', 'noma'
    ],
    categoryAliases: ['agriculture', 'elevage', 'agriculture & elevage', 'agro', 'sahel'],
    adjacentTopics: ['environnement', 'commerce', 'entrepreneuriat', 'cuisine', 'science']
  },
  {
    id: 'automobile',
    label: 'Automobile et mécanique',
    keywords: [
      'automobile', 'voiture', 'voitures', 'auto', 'moto', 'motos', 'mecanique', 'mecanicien',
      'moteur', 'garage', 'garagiste', 'pneu', 'pneus', 'vidange', 'frein', 'batterie auto',
      'conduite', 'permis de conduire', 'code de la route', 'essence', 'diesel', 'hybride',
      'voiture electrique', '4x4', 'suv', 'pickup', 'toyota', 'mercedes', 'carrosserie',
      'piece detachee', 'occasion auto'
    ],
    categoryAliases: ['automobile', 'auto', 'mecanique', 'moto', 'automobile & mecanique'],
    adjacentTopics: ['technologie', 'voyages', 'commerce', 'sport']
  },
  {
    id: 'gaming',
    label: 'Jeux vidéo et gaming',
    keywords: [
      'gaming', 'gamer', 'gamers', 'jeu video', 'jeux video', 'console', 'ps5', 'ps4',
      'playstation', 'xbox', 'nintendo', 'switch', 'pc gamer', 'esport', 'e-sport', 'tournoi',
      'ea fc', 'pes', 'efootball', 'fortnite', 'pubg', 'free fire', 'call of duty', 'cod',
      'minecraft', 'gta', 'stream', 'streamer', 'twitch', 'manette', 'gameplay'
    ],
    categoryAliases: ['gaming', 'jeux video', 'jeu video', 'esport', 'jeux video & gaming'],
    adjacentTopics: ['technologie', 'divertissement', 'sport', 'cinema']
  },
  {
    id: 'environnement',
    label: 'Nature et environnement',
    keywords: [
      'environnement', 'nature', 'ecologie', 'ecologique', 'climat', 'climatique',
      'rechauffement', 'foret', 'arbre', 'reboisement', 'plantation arbres', 'desertification',
      'eau potable', 'riviere', 'recyclage', 'dechet', 'plastique', 'energie solaire',
      'solaire', 'renouvelable', 'biodiversite', 'faune', 'flore', 'parc naturel', 'pollution'
    ],
    categoryAliases: ['environnement', 'nature', 'ecologie', 'climat', 'nature & environnement'],
    adjacentTopics: ['agriculture', 'science', 'voyages', 'sante', 'actualites']
  },
  {
    id: 'science',
    label: 'Sciences et recherche',
    keywords: [
      'science', 'sciences', 'scientifique', 'recherche', 'laboratoire', 'experience',
      'physique', 'chimie', 'biologie', 'mathematiques', 'maths', 'geometrie', 'algebre',
      'astronomie', 'espace', 'planete', 'univers', 'nasa', 'genetique', 'robotique',
      'geologie', 'archeologie', 'publication scientifique', 'decouverte scientifique'
    ],
    categoryAliases: ['science', 'sciences', 'recherche', 'sciences & recherche'],
    adjacentTopics: ['technologie', 'education', 'environnement', 'sante', 'medecine']
  },
  {
    id: 'famille',
    label: 'Famille et parentalité',
    keywords: [
      'famille', 'familial', 'parent', 'parents', 'parentalite', 'maman', 'papa', 'enfant',
      'enfants', 'bebe', 'bebes', 'grossesse', 'naissance', 'allaitement', 'education enfants',
      'foyer', 'frere', 'soeur', 'grand-parents', 'ecole primaire', 'poussette', 'jouet',
      'vie de famille', 'adolescent', 'ado'
    ],
    categoryAliases: ['famille', 'parentalite', 'famille & parentalite', 'parents', 'enfants'],
    adjacentTopics: ['societe', 'vie_quotidienne', 'sante', 'cuisine', 'religion']
  },
  {
    id: 'developpement_personnel',
    label: 'Développement personnel',
    keywords: [
      'developpement personnel', 'motivation', 'motiver', 'confiance en soi', 'estime de soi',
      'productivite', 'habitude', 'habitudes', 'objectif', 'objectifs', 'discipline',
      'reussite', 'mindset', 'etat d esprit', 'gestion du temps', 'procrastination',
      'prise de parole', 'charisme', 'resilience', 'gratitude', 'mentor', 'inspiration',
      'lecture inspirante', 'equilibre de vie'
    ],
    categoryAliases: [
      'developpement personnel',
      'developpement_personnel',
      'motivation',
      'mindset',
      'productivite'
    ],
    adjacentTopics: ['entrepreneuriat', 'education', 'societe', 'sante', 'religion']
  },
  // Legacy compatible categories preserved transparently for historical data & specialized circles
  {
    id: 'medecine',
    label: 'Médecine',
    keywords: [
      'medecine', 'medecin', 'medical', 'medicale', 'docteur', 'clinique', 'diagnostic',
      'traitement', 'medicament', 'posologie', 'pathologie', 'consultation', 'pharmacopee',
      'ordonnance', 'chirurgie', 'infirmier', 'infirmiere', 'cardiologie', 'symptome',
      'hypertension', 'diabete', 'pediatrie', 'gynecologie', 'chu', 'anesthesie',
      'therapeutique', 'recommandations medicales'
    ],
    categoryAliases: ['medecine', 'médecine', 'medecine generale', 'cardiologie', 'clinique'],
    adjacentTopics: ['sante', 'science', 'education'],
    isLegacyAlias: true
  },
  {
    id: 'langues',
    label: 'Langues',
    keywords: [
      'langue', 'langues', 'hausa', 'zarma', 'fulfulde', 'tamajaq', 'francais', 'anglais',
      'arabe', 'dictionnaire', 'traduction', 'traduire', 'vocabulaire', 'grammaire',
      'orthographe', 'prononciation', 'bilingue', 'polyglotte'
    ],
    categoryAliases: ['langues', 'langue', 'linguistique', 'traduction'],
    adjacentTopics: ['education', 'culture', 'voyages', 'societe'],
    isLegacyAlias: true
  }
];

/**
 * Bidirectional legacy topic bridge so users with older `medecine` or `langues`
 * weights seamlessly match modern generalist content (`sante`, `education`, `culture`).
 */
export const LEGACY_TOPIC_EQUIVALENTS: Record<string, string[]> = {
  medecine: ['sante', 'science'],
  sante: ['medecine'],
  langues: ['education', 'culture'],
  education: ['langues'],
  culture: ['langues']
};

const categoryRegistry = new Map<string, InterestCategoryDefinition>();
export const INTEREST_TOPIC_LABELS: Record<string, string> = {};
const TOPIC_KEYWORDS_REGISTRY: Record<string, string[]> = {};
const DYNAMIC_ADJACENT_CLUSTERS: Record<string, string[]> = {};
const CATEGORY_ALIAS_LOOKUP = new Map<string, InterestTopicId>();

interface CompiledKeywordMatcher {
  topic: InterestTopicId;
  singleTokens: Set<string>;
  stemPrefixes: string[];
  phrases: string[];
}

let compiledMatchersDirty = true;
let compiledMatchersCache: CompiledKeywordMatcher[] = [];

export function normalizeTextForMatching(raw: string): string {
  return (raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’`]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function stripSensitivePatterns(text: string): string {
  return (text || '')
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[email-redacted]')
    .replace(/\+?\d[\d\s\-().]{6,18}\d/g, '[phone-redacted]')
    .trim();
}

function registerAliasInternal(aliasRaw: string, topicId: InterestTopicId): void {
  const norm = normalizeTextForMatching(aliasRaw);
  if (norm) {
    CATEGORY_ALIAS_LOOKUP.set(norm, topicId);
  }
}

/**
 * Registers or extends an interest category dynamically at runtime without modifying
 * the core algorithm engine.
 */
export function registerInterestCategory(definition: InterestCategoryDefinition): InterestCategoryDefinition {
  const cleanId = normalizeTextForMatching(definition.id)
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40) as InterestTopicId;

  const finalId = cleanId || 'societe';
  const existing = categoryRegistry.get(finalId);

  const mergedKeywords = Array.from(
    new Set([
      ...(existing?.keywords || []),
      ...(definition.keywords || []).map((k) => normalizeTextForMatching(k)).filter(Boolean)
    ])
  );
  const mergedAliases = Array.from(
    new Set([
      finalId,
      definition.label,
      ...(existing?.categoryAliases || []),
      ...(definition.categoryAliases || [])
    ])
  );
  const mergedAdjacent = Array.from(
    new Set([...(existing?.adjacentTopics || []), ...(definition.adjacentTopics || [])])
  ).filter((adj) => adj !== finalId);

  const stored: InterestCategoryDefinition = {
    id: finalId,
    label: definition.label || existing?.label || finalId,
    description: definition.description ?? existing?.description,
    keywords: mergedKeywords,
    categoryAliases: mergedAliases,
    adjacentTopics: mergedAdjacent,
    isLegacyAlias: definition.isLegacyAlias ?? existing?.isLegacyAlias
  };

  categoryRegistry.set(finalId, stored);
  INTEREST_TOPIC_LABELS[finalId] = stored.label;
  TOPIC_KEYWORDS_REGISTRY[finalId] = stored.keywords;
  DYNAMIC_ADJACENT_CLUSTERS[finalId] = stored.adjacentTopics;

  mergedAliases.forEach((alias) => registerAliasInternal(alias, finalId));
  compiledMatchersDirty = true;

  return stored;
}

for (const def of CORE_INTEREST_CATEGORIES) {
  registerInterestCategory(def);
}

export function getInterestCategoriesCatalog(options?: {
  includeLegacyAliases?: boolean;
}): InterestCategoryDefinition[] {
  const includeLegacy = options?.includeLegacyAliases ?? false;
  return Array.from(categoryRegistry.values()).filter(
    (cat) => includeLegacy || !cat.isLegacyAlias
  );
}

export function getTopicLabel(topicId: string): string {
  return INTEREST_TOPIC_LABELS[topicId] || topicId;
}

export function getAdjacentTopicsFor(topicId: string): string[] {
  return DYNAMIC_ADJACENT_CLUSTERS[topicId] || [];
}

function getCompiledMatchers(): CompiledKeywordMatcher[] {
  if (!compiledMatchersDirty && compiledMatchersCache.length > 0) {
    return compiledMatchersCache;
  }

  const next: CompiledKeywordMatcher[] = [];
  for (const [topic, rawKeywords] of Object.entries(TOPIC_KEYWORDS_REGISTRY)) {
    const singleTokens = new Set<string>();
    const stemPrefixes: string[] = [];
    const phrases: string[] = [];

    for (const kw of rawKeywords) {
      const cleaned = normalizeTextForMatching(kw).replace(/[^a-z0-9-\s]/g, ' ').replace(/\s+/g, ' ').trim();
      if (!cleaned) continue;
      if (cleaned.includes(' ') || cleaned.includes('-')) {
        phrases.push(cleaned);
        if (cleaned.includes('-')) {
          phrases.push(cleaned.replace(/-/g, ' '));
        }
      } else {
        singleTokens.add(cleaned);
        if (cleaned.length >= 6 && /^[a-z]+$/.test(cleaned)) {
          stemPrefixes.push(cleaned);
        }
      }
    }

    next.push({
      topic,
      singleTokens,
      stemPrefixes,
      phrases
    });
  }

  compiledMatchersCache = next;
  compiledMatchersDirty = false;
  return compiledMatchersCache;
}

export function normalizeCategoryToTopic(category?: string | null): InterestTopicId | null {
  if (!category) return null;
  const norm = normalizeTextForMatching(category);
  if (!norm) return null;

  const exact = CATEGORY_ALIAS_LOOKUP.get(norm);
  if (exact) return exact;

  // Underscore / hyphen canonical check
  const underscored = norm.replace(/[\s-]+/g, '_');
  if (categoryRegistry.has(underscored)) {
    return underscored;
  }

  // Specific legacy & UI label rules
  if (norm.includes('medec') || norm.includes('cardio') || norm.includes('clinic')) return 'medecine';
  if (norm.includes('sant') || norm.includes('health') || norm.includes('bien etre')) return 'sante';
  if (norm.includes('foot') || norm.includes('sport') || norm.includes('basket') || norm.includes('fit')) return 'sport';
  if (norm.includes('musiq') || norm.includes('danse') || norm.includes('music') || norm.includes('afrobeat')) return 'musique';
  if (norm.includes('cinem') || norm.includes('film') || norm.includes('serie') || norm.includes('movie')) return 'cinema';
  if (norm.includes('divert') || norm.includes('humour') || norm.includes('comed') || norm.includes('funny')) return 'divertissement';
  if (norm.includes('gaming') || norm.includes('jeux video') || norm.includes('esport') || norm.includes('gamer')) return 'gaming';
  if (norm.includes('cuisin') || norm.includes('gastron') || norm.includes('recett') || norm.includes('food')) return 'cuisine';
  if (norm.includes('voyag') || norm.includes('touris') || norm.includes('decouvert')) return 'voyages';
  if (norm.includes('relig') || norm.includes('spirit') || norm.includes('islam') || norm.includes('chret')) return 'religion';
  if (norm.includes('auto') || norm.includes('mecan') || norm.includes('moto') || norm.includes('voitur')) return 'automobile';
  if (norm.includes('environ') || norm.includes('ecolog') || norm.includes('natur') || norm.includes('climat')) return 'environnement';
  if (norm.includes('famill') || norm.includes('parent') || norm.includes('enfant')) return 'famille';
  if (norm.includes('developpement perso') || norm.includes('motivat') || norm.includes('mindset')) {
    return 'developpement_personnel';
  }
  if (norm.includes('beaute') || norm.includes('mode') || norm.includes('fashion') || norm.includes('coutur')) return 'mode';
  if (norm.includes('photo') || norm.includes('peint') || norm.includes('dessin') || norm.includes('graph') || norm.includes('art')) {
    return 'art_photo';
  }
  if (norm.includes('commer') || norm.includes('econom') || norm.includes('finan') || norm.includes('vent')) {
    return 'commerce';
  }
  if (norm.includes('entrepren') || norm.includes('busi') || norm.includes('startup') || norm.includes('pme')) {
    return 'entrepreneuriat';
  }
  if (norm.includes('tech') || norm.includes('info') || norm.includes('digital') || norm.includes('numer') || norm === 'ia') {
    return 'technologie';
  }
  if (norm.includes('educ') || norm.includes('etud') || norm.includes('format') || norm.includes('scol') || norm.includes('univ')) {
    return 'education';
  }
  if (norm.includes('scien') || norm.includes('recherch') || norm.includes('math') || norm.includes('biolog')) {
    return 'science';
  }
  if (norm.includes('actu') || norm.includes('news') || norm.includes('monde') || norm.includes('polit')) {
    return 'actualites';
  }
  if (norm.includes('agri') || norm.includes('elevag') || norm.includes('ferm') || norm.includes('sahel')) {
    return 'agriculture';
  }
  if (norm.includes('lang')) return 'langues';
  if (norm.includes('quotid') || norm.includes('lifestyle') || norm.includes('maison')) return 'vie_quotidienne';
  if (norm.includes('cultur') || norm.includes('histoir') || norm.includes('tradit') || norm.includes('patrim')) {
    return 'culture';
  }
  if (norm.includes('soci') || norm.includes('relat') || norm.includes('commu')) return 'societe';
  return null;
}

export function extractHashtags(text: string): string[] {
  const matches = (text || '').match(/#[a-zA-Z0-9À-ÿ_]{2,40}/g) || [];
  const seen = new Set<string>();
  for (const tag of matches) {
    const clean = normalizeTextForMatching(tag.slice(1)).replace(/[^a-z0-9_]/g, '');
    if (clean.length >= 2) seen.add(clean);
  }
  return Array.from(seen).slice(0, 12);
}

function tokenizeNormalizedSegment(text: string): { padded: string; tokens: string[] } {
  const clean = normalizeTextForMatching(text)
    .replace(/[^a-z0-9-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) {
    return { padded: '', tokens: [] };
  }
  const tokens = clean.split(' ').filter(Boolean);
  return {
    padded: ` ${clean} `,
    tokens
  };
}

function scoreSegmentAgainstMatchers(
  segmentText: string,
  weightPerHit: number,
  source: 'title' | 'body',
  accumulator: Map<InterestTopicId, { score: number; terms: Set<string>; sources: Set<'title' | 'body' | 'hashtag' | 'category'> }>
): void {
  const { padded, tokens } = tokenizeNormalizedSegment(segmentText);
  if (tokens.length === 0) return;

  const tokenSet = new Set(tokens);
  const singularVariants = new Set<string>();
  for (const tok of tokens) {
    if (tok.length >= 4 && (tok.endsWith('s') || tok.endsWith('x'))) {
      singularVariants.add(tok.slice(0, -1));
    }
  }

  const matchers = getCompiledMatchers();
  for (const matcher of matchers) {
    const hitTerms: string[] = [];

    for (const phrase of matcher.phrases) {
      if (padded.includes(` ${phrase} `)) {
        hitTerms.push(phrase);
      }
    }

    for (const tok of tokenSet) {
      if (matcher.singleTokens.has(tok)) {
        hitTerms.push(tok);
      }
    }

    for (const sing of singularVariants) {
      if (matcher.singleTokens.has(sing) && !tokenSet.has(sing)) {
        hitTerms.push(sing);
      }
    }

    if (hitTerms.length > 0) {
      const uniqueHits = Array.from(new Set(hitTerms));
      const existing = accumulator.get(matcher.topic) || {
        score: 0,
        terms: new Set<string>(),
        sources: new Set<'title' | 'body' | 'hashtag' | 'category'>()
      };
      // Cap intra-segment boost at 5 hits so repetitive spam doesn't override multi-topic nuance
      const effectiveHits = Math.min(5, uniqueHits.length);
      existing.score += effectiveHits * weightPerHit;
      uniqueHits.slice(0, 6).forEach((t) => existing.terms.add(t));
      existing.sources.add(source);
      accumulator.set(matcher.topic, existing);
    }
  }
}

export function analyzeStructuredTextTopics(input: {
  title?: string | null;
  body?: string | null;
  description?: string | null;
  hashtags?: string[];
  categoryHint?: string | null;
}): TextTopicAnalysisResult {
  const accumulator = new Map<
    InterestTopicId,
    { score: number; terms: Set<string>; sources: Set<'title' | 'body' | 'hashtag' | 'category'> }
  >();

  const ensureEntry = (topic: InterestTopicId) => {
    let entry = accumulator.get(topic);
    if (!entry) {
      entry = { score: 0, terms: new Set<string>(), sources: new Set() };
      accumulator.set(topic, entry);
    }
    return entry;
  };

  const categoryTopic = normalizeCategoryToTopic(input.categoryHint);
  if (categoryTopic) {
    const entry = ensureEntry(categoryTopic);
    entry.score += 3.5;
    if (input.categoryHint) entry.terms.add(normalizeTextForMatching(input.categoryHint));
    entry.sources.add('category');
  }

  const combinedForHashtags = `${input.title || ''} ${input.body || ''} ${input.description || ''}`;
  const extractedTags = extractHashtags(combinedForHashtags);
  const explicitTags = (input.hashtags || [])
    .map((t) => normalizeTextForMatching(t.replace(/^#/, '')).replace(/[^a-z0-9_]/g, ''))
    .filter((t) => t.length >= 2);
  const hashtags = Array.from(new Set([...explicitTags, ...extractedTags])).slice(0, 12);

  if (input.title && input.title.trim()) {
    scoreSegmentAgainstMatchers(input.title, 2.0, 'title', accumulator);
  }

  const bodyCombined = [input.body || '', input.description || ''].filter(Boolean).join(' ').trim();
  if (bodyCombined) {
    scoreSegmentAgainstMatchers(bodyCombined, 1.0, 'body', accumulator);
  }

  for (const tag of hashtags) {
    const tagSpaced = tag.replace(/_/g, ' ');
    const mapped = normalizeCategoryToTopic(tagSpaced);
    if (mapped) {
      const entry = ensureEntry(mapped);
      entry.score += 2.5;
      entry.terms.add(`#${tag}`);
      entry.sources.add('hashtag');
    } else {
      // Check keyword match on split hashtag words (e.g. #recettemaison -> recette maison)
      const tempMap = new Map<
        InterestTopicId,
        { score: number; terms: Set<string>; sources: Set<'title' | 'body' | 'hashtag' | 'category'> }
      >();
      scoreSegmentAgainstMatchers(tagSpaced, 2.0, 'body', tempMap);
      tempMap.forEach((val, topic) => {
        const entry = ensureEntry(topic);
        entry.score += Math.min(2.5, val.score);
        entry.terms.add(`#${tag}`);
        entry.sources.add('hashtag');
      });
    }
  }

  const details: TextTopicMatchDetail[] = Array.from(accumulator.entries())
    .sort((a, b) => b[1].score - a[1].score)
    .slice(0, 6)
    .map(([topic, info]) => ({
      topic,
      score: Math.round(info.score * 100) / 100,
      matchedTerms: Array.from(info.terms),
      sources: Array.from(info.sources)
    }));

  return {
    topics: details.map((d) => d.topic),
    details,
    hashtags
  };
}

/**
 * Backward-compatible multi-topic text extractor. Automatically weights the leading line
 * (when a multiline post has a clear title/subject line) plus hashtags and categoryHint.
 */
export function extractTopicsFromText(text: string, categoryHint?: string | null): InterestTopicId[] {
  const safeText = (text || '').trim();
  if (!safeText) {
    const cat = normalizeCategoryToTopic(categoryHint);
    return cat ? [cat] : [];
  }

  const lines = safeText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  let title = '';
  let body = safeText;

  if (lines.length > 1 && lines[0].length <= 100) {
    title = lines[0];
    body = lines.slice(1).join(' ');
  }

  return analyzeStructuredTextTopics({
    title,
    body,
    categoryHint
  }).topics;
}

export function sanitizeAlgorithmMetadata(
  raw?: Record<string, unknown> | null
): AlgorithmEventMetadata {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const clean: AlgorithmEventMetadata = {};
  let count = 0;

  for (const [key, val] of Object.entries(raw)) {
    if (count >= MAX_METADATA_KEYS) break;
    const trimmedKey = key.trim().slice(0, 48);
    if (!trimmedKey || !/^[a-zA-Z0-9_]+$/.test(trimmedKey)) continue;
    if (FORBIDDEN_METADATA_KEYS.has(trimmedKey.toLowerCase())) continue;
    if (val === null || val === undefined) continue;

    if (typeof val === 'string') {
      const sanitized = stripSensitivePatterns(val).slice(0, 120);
      if (sanitized.length > 0) {
        clean[trimmedKey] = sanitized;
        count += 1;
      }
    } else if (typeof val === 'number' && Number.isFinite(val)) {
      clean[trimmedKey] = Math.round(val * 1000) / 1000;
      count += 1;
    } else if (typeof val === 'boolean') {
      clean[trimmedKey] = val;
      count += 1;
    } else if (Array.isArray(val)) {
      const safeArr = val
        .filter((item): item is string => typeof item === 'string')
        .map((item) => stripSensitivePatterns(item).slice(0, 48))
        .filter(Boolean)
        .slice(0, 8);
      if (safeArr.length > 0) {
        clean[trimmedKey] = safeArr;
        count += 1;
      }
    }
  }

  return clean;
}

export function isValidFirestoreDocId(id: string, maxLen = 260): boolean {
  return typeof id === 'string' && id.length >= 1 && id.length <= maxLen && /^[a-zA-Z0-9_-]+$/.test(id);
}

export function inferTopicsFromEvent(event: AlgorithmEvent): InterestTopicId[] {
  const topics = new Set<InterestTopicId>();
  const meta = event.metadata || {};

  if (Array.isArray(meta.topics)) {
    meta.topics.forEach((item) => {
      if (typeof item === 'string') {
        const mapped =
          normalizeCategoryToTopic(item) ||
          (item in INTEREST_TOPIC_LABELS ? (item as InterestTopicId) : null);
        if (mapped) topics.add(mapped);
      }
    });
  }

  if (typeof meta.category === 'string') {
    const mapped = normalizeCategoryToTopic(meta.category);
    if (mapped) topics.add(mapped);
  }

  if (Array.isArray(meta.hashtags)) {
    meta.hashtags.forEach((tag) => {
      if (typeof tag === 'string') {
        extractTopicsFromText(`#${tag.replace(/^#/, '')}`).forEach((t) => topics.add(t));
      }
    });
  }

  if (typeof meta.queryNormalized === 'string') {
    extractTopicsFromText(meta.queryNormalized).forEach((t) => topics.add(t));
  }

  if (typeof meta.topicText === 'string') {
    extractTopicsFromText(meta.topicText).forEach((t) => topics.add(t));
  }

  return Array.from(topics).slice(0, 6);
}

export function computeDecayFactor(previousIso: string | undefined, nowIso: string): number {
  if (!previousIso) return 1;
  const prevMs = Date.parse(previousIso);
  const nowMs = Date.parse(nowIso);
  if (!Number.isFinite(prevMs) || !Number.isFinite(nowMs) || nowMs <= prevMs) return 1;
  const daysElapsed = (nowMs - prevMs) / (1000 * 60 * 60 * 24);
  if (daysElapsed < 0.01) return 1;
  return Math.pow(0.5, daysElapsed / INTEREST_HALF_LIFE_DAYS);
}

export function normalizeInterestMap(raw: Record<string, number>): Record<string, number> {
  const entries = Object.entries(raw)
    .filter(([, score]) => Number.isFinite(score) && score > 0.01)
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX_TRACKED_TOPICS);

  const normalized: Record<string, number> = {};
  for (const [k, v] of entries) {
    normalized[k] = Math.min(1000, Math.round(v * 100) / 100);
  }
  return normalized;
}

/**
 * Losslessly migrates older v1 UserInterestProfile documents (e.g., `medecine` / `langues`
 * or legacy raw display labels) to the universal interest taxonomy without discarding history.
 */
export function migrateInterestProfile(profile: UserInterestProfile): UserInterestProfile {
  const migratedInterests: Record<string, number> = {};

  for (const [rawKey, rawScore] of Object.entries(profile.interests || {})) {
    if (!Number.isFinite(rawScore) || rawScore <= 0.01) continue;
    const key =
      rawKey in INTEREST_TOPIC_LABELS
        ? rawKey
        : normalizeCategoryToTopic(rawKey) || rawKey;
    migratedInterests[key] = (migratedInterests[key] || 0) + rawScore;
  }

  const normalized = normalizeInterestMap(migratedInterests);
  const topTopics = Object.entries(normalized)
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX_TOP_TOPICS)
    .map(([topic]) => topic);

  return {
    userId: profile.userId,
    interests: normalized,
    topTopics,
    affinityAuthors: profile.affinityAuthors ? { ...profile.affinityAuthors } : {},
    affinityCircles: profile.affinityCircles ? { ...profile.affinityCircles } : {},
    decayVersion: Math.max(ALGORITHM_DECAY_VERSION, Math.floor(profile.decayVersion || 1)),
    totalSignals: Math.max(0, Math.floor(profile.totalSignals || 0)),
    updatedAt: profile.updatedAt || new Date().toISOString()
  };
}

/**
 * Produces a strictly Firestore-rules-compliant payload matching `isValidUserInterestProfile`.
 */
export function toFirestoreSafeInterestProfile(profile: UserInterestProfile): UserInterestProfile {
  const safeInterests = normalizeInterestMap(profile.interests || {});
  const topTopics = Object.entries(safeInterests)
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX_TOP_TOPICS)
    .map(([t]) => t);

  const safeAuthors = Object.fromEntries(
    Object.entries(profile.affinityAuthors || {})
      .filter(([k, v]) => isValidFirestoreDocId(k, 128) && Number.isFinite(v) && v > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, MAX_AFFINITY_AUTHORS)
      .map(([k, v]) => [k, Math.round(v * 100) / 100])
  );

  const safeCircles = Object.fromEntries(
    Object.entries(profile.affinityCircles || {})
      .filter(([k, v]) => isValidFirestoreDocId(k, 128) && Number.isFinite(v) && v > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, MAX_AFFINITY_CIRCLES)
      .map(([k, v]) => [k, Math.round(v * 100) / 100])
  );

  return {
    userId: profile.userId,
    interests: safeInterests,
    topTopics,
    affinityAuthors: safeAuthors,
    affinityCircles: safeCircles,
    decayVersion: Math.max(1, Math.floor(profile.decayVersion || ALGORITHM_DECAY_VERSION)),
    totalSignals: Math.max(0, Math.floor(profile.totalSignals || 0)),
    updatedAt: (profile.updatedAt || new Date().toISOString()).slice(0, 64)
  };
}

export function foldEventIntoInterestProfile(
  current: UserInterestProfile | null,
  event: AlgorithmEvent
): UserInterestProfile {
  const nowIso = event.timestamp || new Date().toISOString();
  const base: UserInterestProfile = current
    ? migrateInterestProfile(current)
    : {
        userId: event.userId,
        interests: {},
        topTopics: [],
        affinityAuthors: {},
        affinityCircles: {},
        decayVersion: ALGORITHM_DECAY_VERSION,
        totalSignals: 0,
        updatedAt: nowIso
      };

  const decay = computeDecayFactor(current?.updatedAt, nowIso);
  if (decay < 0.999) {
    for (const k of Object.keys(base.interests)) {
      base.interests[k] = base.interests[k] * decay;
    }
    if (base.affinityAuthors) {
      for (const k of Object.keys(base.affinityAuthors)) {
        base.affinityAuthors[k] = base.affinityAuthors[k] * decay;
      }
    }
    if (base.affinityCircles) {
      for (const k of Object.keys(base.affinityCircles)) {
        base.affinityCircles[k] = base.affinityCircles[k] * decay;
      }
    }
  }

  const baseWeight = EVENT_INTEREST_WEIGHTS[event.eventType] ?? 0.5;
  const topics = inferTopicsFromEvent(event);

  topics.forEach((topic, idx) => {
    const rankFactor = idx === 0 ? 1 : idx === 1 ? 0.78 : Math.max(0.35, 0.62 - (idx - 2) * 0.1);
    const prev = base.interests[topic] || 0;
    // Sublinear saturation dampening prevents a single dominant topic from locking out other interests
    const effectiveDelta =
      baseWeight > 0
        ? (baseWeight * rankFactor) / (1 + prev / 65)
        : baseWeight * rankFactor;
    const next = Math.max(0, prev + effectiveDelta);
    if (next <= 0.05) {
      delete base.interests[topic];
    } else {
      base.interests[topic] = next;
    }
  });

  const authorId =
    typeof event.metadata?.authorId === 'string' && isValidFirestoreDocId(event.metadata.authorId, 128)
      ? event.metadata.authorId
      : event.targetType === 'profile' && isValidFirestoreDocId(event.targetId, 128)
        ? event.targetId
        : null;

  if (authorId && authorId !== event.userId) {
    const authors = base.affinityAuthors || {};
    const nextAuthor = Math.max(0, (authors[authorId] || 0) + baseWeight);
    if (nextAuthor <= 0.05) {
      delete authors[authorId];
    } else {
      authors[authorId] = Math.round(nextAuthor * 100) / 100;
    }
    const sortedAuthors = Object.entries(authors)
      .sort((a, b) => b[1] - a[1])
      .slice(0, MAX_AFFINITY_AUTHORS);
    base.affinityAuthors = Object.fromEntries(sortedAuthors);
  }

  const circleId =
    typeof event.metadata?.circleId === 'string' &&
    event.metadata.circleId !== 'public' &&
    isValidFirestoreDocId(event.metadata.circleId, 128)
      ? event.metadata.circleId
      : (event.targetType === 'circle' || event.targetType === 'group') && isValidFirestoreDocId(event.targetId, 128)
        ? event.targetId
        : null;

  if (circleId) {
    const circles = base.affinityCircles || {};
    const nextCircle = Math.max(0, (circles[circleId] || 0) + baseWeight);
    if (nextCircle <= 0.05) {
      delete circles[circleId];
    } else {
      circles[circleId] = Math.round(nextCircle * 100) / 100;
    }
    const sortedCircles = Object.entries(circles)
      .sort((a, b) => b[1] - a[1])
      .slice(0, MAX_AFFINITY_CIRCLES);
    base.affinityCircles = Object.fromEntries(sortedCircles);
  }

  base.interests = normalizeInterestMap(base.interests);
  base.topTopics = Object.entries(base.interests)
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX_TOP_TOPICS)
    .map(([topic]) => topic);
  base.decayVersion = ALGORITHM_DECAY_VERSION;
  base.totalSignals = (base.totalSignals || 0) + 1;
  base.updatedAt = nowIso;

  return base;
}

export function foldEventIntoUserStats(
  current: AlgorithmUserStats | null,
  event: AlgorithmEvent
): AlgorithmUserStats {
  const nowIso = event.timestamp || new Date().toISOString();
  const prevDay = current?.lastEventAt ? current.lastEventAt.slice(0, 10) : '';
  const eventDay = nowIso.slice(0, 10);
  const nextActiveDays =
    (current?.activeDays || 0) + (eventDay && eventDay !== prevDay ? 1 : current ? 0 : 1);

  const stats: AlgorithmUserStats = {
    userId: event.userId,
    totalEvents: (current?.totalEvents || 0) + 1,
    viewsCount: current?.viewsCount || 0,
    likesCount: current?.likesCount || 0,
    commentsCount: current?.commentsCount || 0,
    sharesCount: current?.sharesCount || 0,
    savesCount: current?.savesCount || 0,
    videoCompletionsCount: current?.videoCompletionsCount || 0,
    searchesCount: current?.searchesCount || 0,
    activeDays: Math.max(1, nextActiveDays),
    lastEventAt: nowIso,
    updatedAt: nowIso
  };

  switch (event.eventType) {
    case 'post_view':
    case 'video_view':
      stats.viewsCount += 1;
      break;
    case 'post_like':
      stats.likesCount += 1;
      break;
    case 'post_comment':
      stats.commentsCount += 1;
      break;
    case 'post_share':
      stats.sharesCount += 1;
      break;
    case 'post_save':
      stats.savesCount += 1;
      break;
    case 'video_completion':
      stats.videoCompletionsCount = (stats.videoCompletionsCount || 0) + 1;
      break;
    case 'search':
      stats.searchesCount = (stats.searchesCount || 0) + 1;
      break;
    default:
      break;
  }

  return stats;
}

const GENERIC_CAMERA_OR_FILE_TOKENS = new Set<string>([
  'img', 'vid', 'dsc', 'dcim', 'pxl', 'screenshot', 'capture', 'photo', 'image', 'video',
  'audio', 'file', 'doc', 'document', 'media', 'upload', 'tmp', 'temp', 'wa', 'whatsapp',
  'mp4', 'mov', 'webm', 'mkv', 'jpg', 'jpeg', 'png', 'webp', 'gif', 'mp3', 'wav', 'pdf',
  'https', 'http', 'www', 'com', 'org', 'net', 'fr', 'html', 'php', 'index'
]);

/**
 * Extracts descriptive, non-generic terms from media filenames or public link paths
 * (skipping base64 URIs, UUIDs, camera timestamps like IMG_20260412, and query tokens).
 */
export function extractMeaningfulMediaTerms(
  rawInputs: Array<string | undefined | null>
): string[] {
  const terms: string[] = [];
  const seen = new Set<string>();

  for (const raw of rawInputs) {
    if (!raw || typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith('data:')) continue;

    let cleanSource = trimmed;
    if (/^https?:\/\//i.test(trimmed)) {
      try {
        const u = new URL(trimmed);
        cleanSource = `${u.hostname.replace(/^www\./, '')} ${u.pathname}`;
      } catch {
        cleanSource = trimmed.split('?')[0];
      }
    }

    const sanitized = stripSensitivePatterns(cleanSource);
    if (sanitized.includes('[email-redacted]') || sanitized.includes('[phone-redacted]')) {
      continue;
    }

    const norm = normalizeTextForMatching(sanitized)
      .replace(/\.[a-z0-9]{2,5}$/i, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();

    for (const token of norm.split(' ')) {
      if (token.length < 3) continue;
      if (/^\d+$/.test(token)) continue;
      if (/^[a-f0-9]{8,}$/.test(token)) continue;
      if (GENERIC_CAMERA_OR_FILE_TOKENS.has(token)) continue;
      if (!seen.has(token)) {
        seen.add(token);
        terms.push(token);
        if (terms.length >= 12) return terms;
      }
    }
  }

  return terms;
}

export function evaluateContentQualityAndAuthenticity(params: {
  publishedAt: string;
  viewsCount: number;
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  savesCount: number;
  hidesCount: number;
  reportsCount: number;
  videoCompletionsCount: number;
  hasRichMedia?: boolean;
  hasPoll?: boolean;
  hasExternalLink?: boolean;
  textSample?: string;
  topicMatchCount?: number;
  hashtagCount?: number;
  nowMs?: number;
}): {
  qualityScore: number;
  popularityScore: number;
  decayScore: number;
  qualityBreakdown: ContentQualityBreakdown;
} {
  const nowMs = params.nowMs ?? Date.now();
  const pubMs = Date.parse(params.publishedAt);
  const ageHours = Number.isFinite(pubMs) ? Math.max(0, (nowMs - pubMs) / 3600000) : 24;

  // Popularity reflects raw community volume (kept distinct from content quality)
  const positiveWeighted =
    params.viewsCount * 0.15 +
    params.likesCount * 2.0 +
    params.commentsCount * 3.2 +
    params.sharesCount * 4.8 +
    params.savesCount * 4.2 +
    params.videoCompletionsCount * 5.5 +
    (params.hasRichMedia ? 2.0 : 0);

  const negativeWeighted = params.hidesCount * 5.0 + params.reportsCount * 10.0;
  const rawPopularity = Math.max(0, positiveWeighted - negativeWeighted * 0.6);

  // 1. Informational depth (text structure, readability, rich context)
  const rawText = (params.textSample || '').trim();
  const words = rawText
    ? rawText
        .replace(/#[a-zA-Z0-9À-ÿ_]+/g, ' ')
        .trim()
        .split(/\s+/)
        .filter((w) => w.length >= 2)
    : [];
  const wordCount = words.length;
  const sentenceCount = rawText ? rawText.split(/[.!?\n]+/).filter((s) => s.trim().length > 4).length : 0;

  let informationalDepth = 10;
  if (rawText.length > 0) {
    informationalDepth += Math.min(12, Math.log1p(wordCount) * 3.1);
    if (sentenceCount >= 2) informationalDepth += 3;
    if (wordCount >= 18) informationalDepth += 2;
  }
  if (params.hasRichMedia) informationalDepth += 3;
  if (params.hasPoll) informationalDepth += 2.5;
  if (params.hasExternalLink) informationalDepth += 1.5;
  informationalDepth = Math.min(28, informationalDepth);

  // 2. Topic relevance confidence (higher when clear subject signals exist)
  const topicMatches = params.topicMatchCount ?? 0;
  const topicRelevanceConfidence =
    topicMatches >= 2 ? 16 : topicMatches === 1 ? 11 : rawText.length >= 15 ? 5 : 2;

  // 3. Authentic engagement (weights saves/comments/shares/completions & healthy ratio over blind likes)
  const deepEngagement =
    params.commentsCount * 3.5 +
    params.sharesCount * 4.8 +
    params.savesCount * 4.2 +
    params.videoCompletionsCount * 5.2 +
    params.likesCount * 0.8;
  const interactionRate =
    params.viewsCount > 0
      ? (params.likesCount + params.commentsCount * 2 + params.sharesCount * 3 + params.savesCount * 2.5) /
        Math.max(1, params.viewsCount)
      : params.commentsCount + params.sharesCount + params.savesCount > 0
        ? 0.25
        : 0;
  const authenticEngagement = Math.min(
    34,
    Math.log1p(deepEngagement) * 5.5 + Math.min(14, interactionRate * 22)
  );

  // 4. Freshness bonus so genuine recent posts are not starved at 0 likes
  const freshnessBonus = ageHours <= 24 ? Math.max(0, 10 * (1 - ageHours / 24)) : 0;

  // 5. Negative user feedback
  const negativeRatio =
    params.viewsCount >= 10
      ? (params.hidesCount + params.reportsCount * 2) / params.viewsCount
      : 0;
  const negativePenalty = Math.min(
    60,
    params.hidesCount * 5.5 + params.reportsCount * 11.0 + (negativeRatio > 0.15 ? 16 : 0)
  );

  // 6. Suspicious / artificial behavior heuristics
  const suspicionFlags: string[] = [];
  let artificialPenalty = 0;

  const hashtagCount = params.hashtagCount ?? (rawText.match(/#[a-zA-Z0-9À-ÿ_]+/g)?.length || 0);
  if (hashtagCount > 8 || (hashtagCount >= 4 && wordCount > 0 && hashtagCount > wordCount * 0.7)) {
    suspicionFlags.push('hashtag_stuffing');
    artificialPenalty += 12;
  }

  if (words.length >= 6) {
    const freq = new Map<string, number>();
    words.forEach((w) => {
      const lw = normalizeTextForMatching(w);
      if (lw.length >= 3) freq.set(lw, (freq.get(lw) || 0) + 1);
    });
    const maxRepeat = Math.max(0, ...freq.values());
    const uniqueRatio = freq.size / Math.max(1, words.length);
    if (maxRepeat >= 5 || (words.length >= 10 && uniqueRatio < 0.35)) {
      suspicionFlags.push('repetitive_spam');
      artificialPenalty += 14;
    }
  }

  if (rawText.length >= 20) {
    const letters = rawText.replace(/[^a-zA-ZÀ-ÿ]/g, '');
    const upper = rawText.replace(/[^A-ZÀ-Ý]/g, '');
    const exclamations = (rawText.match(/[!?]{3,}/g) || []).length;
    if ((letters.length >= 15 && upper.length / letters.length > 0.65) || exclamations >= 2) {
      suspicionFlags.push('excessive_caps_or_punctuation');
      artificialPenalty += 8;
    }
  }

  // Abnormal like spike with zero views AND zero comments/saves/shares suggests artificial boosting
  if (
    params.likesCount >= 25 &&
    params.viewsCount === 0 &&
    params.commentsCount === 0 &&
    params.sharesCount === 0 &&
    params.savesCount === 0
  ) {
    suspicionFlags.push('engagement_anomaly');
    artificialPenalty += 14;
  }

  artificialPenalty = Math.min(35, artificialPenalty);

  const rawQuality =
    informationalDepth +
    topicRelevanceConfidence +
    authenticEngagement +
    freshnessBonus -
    negativePenalty -
    artificialPenalty;

  const qualityScore = Math.round(Math.max(0, Math.min(100, rawQuality)) * 100) / 100;
  const popularityScore = Math.round(rawPopularity * 100) / 100;
  const decayScore =
    Math.round(((popularityScore + 1) / Math.pow(ageHours + 2, 1.35)) * 1000) / 1000;

  return {
    qualityScore,
    popularityScore,
    decayScore,
    qualityBreakdown: {
      informationalDepth: Math.round(informationalDepth * 100) / 100,
      topicRelevanceConfidence: Math.round(topicRelevanceConfidence * 100) / 100,
      authenticEngagement: Math.round(authenticEngagement * 100) / 100,
      freshnessBonus: Math.round(freshnessBonus * 100) / 100,
      negativePenalty: Math.round(negativePenalty * 100) / 100,
      artificialPenalty: Math.round(artificialPenalty * 100) / 100,
      suspicionFlags,
      finalQualityScore: qualityScore
    }
  };
}

export function computeContentScores(params: {
  publishedAt: string;
  viewsCount: number;
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  savesCount: number;
  hidesCount: number;
  reportsCount: number;
  videoCompletionsCount: number;
  hasRichMedia?: boolean;
  hasPoll?: boolean;
  hasExternalLink?: boolean;
  textSample?: string;
  topicMatchCount?: number;
  hashtagCount?: number;
  nowMs?: number;
}): { qualityScore: number; popularityScore: number; decayScore: number } {
  const { qualityScore, popularityScore, decayScore } =
    evaluateContentQualityAndAuthenticity(params);
  return { qualityScore, popularityScore, decayScore };
}

export interface ContentAnalysisExtraOptions {
  categoryHint?: string | null;
  viewsCount?: number;
  likesCount?: number;
  commentsCount?: number;
  sharesCount?: number;
  savesCount?: number;
  hidesCount?: number;
  reportsCount?: number;
  videoCompletionsCount?: number;
  captionsText?: string | null;
  transcriptText?: string | null;
  altText?: string | null;
  multimodalLabels?: string[];
  nowMs?: number;
}

function buildMediaModalityReport(params: {
  mediaKind: ContentMediaModalityReport['kind'];
  count: number;
  extractedMetadataTerms: string[];
  hasTextContext: boolean;
  hasCaptionsOrTranscript: boolean;
  hasVerifiedMultimodalLabels: boolean;
}): ContentMediaModalityReport {
  let status: ContentMediaAnalysisStatus = 'text_only';
  let notes = 'Publication textuelle analysée via contexte linguistique et thématique.';

  if (params.mediaKind === 'image') {
    if (params.hasVerifiedMultimodalLabels) {
      status = 'multimodal_verified';
      notes = 'Image enrichie par étiquettes visuelles vérifiées et métadonnées associées.';
    } else if (params.hasTextContext || params.extractedMetadataTerms.length > 0) {
      status = 'metadata_only';
      notes =
        "Photo classée via légende, description, catégorie ou nom de fichier ; aucun moteur de vision par ordinateur n'analyse les pixels actuellement.";
    } else {
      status = 'unclassified_media';
      notes =
        "Photo sans légende ni métadonnées exploitables ; reconnaissance visuelle par ordinateur non activée.";
    }
  } else if (params.mediaKind === 'video') {
    if (params.hasVerifiedMultimodalLabels) {
      status = 'multimodal_verified';
      notes = 'Vidéo enrichie par analyse multimodale et métadonnées vérifiées.';
    } else if (params.hasCaptionsOrTranscript) {
      status = 'captions_or_transcript';
      notes = 'Vidéo analysée à partir des sous-titres/transcriptions et de la description.';
    } else if (params.hasTextContext || params.extractedMetadataTerms.length > 0) {
      status = 'metadata_only';
      notes =
        'Vidéo classée via description, légende, catégorie ou métadonnées de fichier ; aucune analyse automatique des images vidéo ou audio sans transcription fournie.';
    } else {
      status = 'unclassified_media';
      notes =
        'Vidéo sans description, légende ni transcription ; flux vidéo brut non décodé.';
    }
  } else if (params.mediaKind === 'audio' || params.mediaKind === 'document') {
    if (params.hasCaptionsOrTranscript) {
      status = 'captions_or_transcript';
      notes = 'Média analysé à partir de sa transcription et de ses métadonnées.';
    } else if (params.hasTextContext || params.extractedMetadataTerms.length > 0) {
      status = 'metadata_only';
      notes = 'Média classé via titre, description et nom de fichier.';
    } else {
      status = 'unclassified_media';
      notes = 'Média sans métadonnées descriptives exploitables.';
    }
  } else if (params.mediaKind === 'poll') {
    status = 'metadata_only';
    notes = 'Sondage analysé via question, options de vote et texte associé.';
  } else if (params.mediaKind === 'link') {
    status = 'metadata_only';
    notes = 'Lien analysé via texte d’accompagnement et chemin d’URL non sensible.';
  }

  return {
    kind: params.mediaKind,
    count: params.count,
    status,
    visualRecognitionOperational: params.hasVerifiedMultimodalLabels && params.mediaKind === 'image',
    videoTranscriptionOperational:
      params.hasCaptionsOrTranscript && (params.mediaKind === 'video' || params.mediaKind === 'audio'),
    extractedMetadataTerms: params.extractedMetadataTerms,
    notes
  };
}

export function buildGroupPostIntelligenceReport(
  post: GroupPost,
  options?: ContentAnalysisExtraOptions
): ContentIntelligenceReport {
  const rawContent = (post.content || '').trim();
  const lines = rawContent.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const leadingTitle = lines.length > 1 && lines[0].length <= 110 ? lines[0] : '';
  const bodyContent = leadingTitle ? lines.slice(1).join(' ') : rawContent;

  const pollText = post.poll
    ? `${post.poll.question || ''} ${(post.poll.options || []).map((o) => o.text).join(' ')}`
    : '';
  const mediaTerms = extractMeaningfulMediaTerms([
    ...(post.media || []).map((m) => m.name),
    post.externalLink
  ]);
  const extraDescriptions = [
    pollText,
    options?.altText || '',
    options?.captionsText || '',
    options?.transcriptText || '',
    mediaTerms.join(' '),
    ...(options?.multimodalLabels || [])
  ]
    .filter(Boolean)
    .join(' ');

  const analysis = analyzeStructuredTextTopics({
    title: leadingTitle,
    body: bodyContent,
    description: extraDescriptions,
    hashtags: options?.multimodalLabels,
    categoryHint: options?.categoryHint
  });

  const mappedCategory = normalizeCategoryToTopic(options?.categoryHint);
  const detectedTopics = analysis.topics;
  const primaryTopic: InterestTopicId =
    detectedTopics[0] || mappedCategory || 'vie_quotidienne';
  const secondaryTopics = detectedTopics.filter((t) => t !== primaryTopic);
  const categories = mappedCategory
    ? Array.from(new Set([mappedCategory, primaryTopic, ...secondaryTopics]))
    : detectedTopics.length > 0
      ? detectedTopics
      : ['vie_quotidienne'];

  const viewsCount = Math.max(0, options?.viewsCount ?? 0);
  const likesCount = Math.max(0, options?.likesCount ?? post.reactionCount ?? 0);
  const commentsCount = Math.max(0, options?.commentsCount ?? post.commentCount ?? 0);
  const sharesCount = Math.max(0, options?.sharesCount ?? post.shareCount ?? 0);
  const savesCount = Math.max(0, options?.savesCount ?? post.savedBy?.length ?? 0);
  const hidesCount = Math.max(0, options?.hidesCount ?? 0);
  const reportsCount = Math.max(0, options?.reportsCount ?? 0);
  const videoCompletionsCount = Math.max(0, options?.videoCompletionsCount ?? 0);

  const hasRichMedia = (post.media && post.media.length > 0) || Boolean(post.poll);
  const hasPoll = Boolean(post.poll);
  const hasExternalLink = Boolean(post.externalLink);
  const scored = evaluateContentQualityAndAuthenticity({
    publishedAt: post.createdAt || new Date().toISOString(),
    viewsCount,
    likesCount,
    commentsCount,
    sharesCount,
    savesCount,
    hidesCount,
    reportsCount,
    videoCompletionsCount,
    hasRichMedia,
    hasPoll,
    hasExternalLink,
    textSample: `${rawContent} ${pollText}`.trim(),
    topicMatchCount: detectedTopics.length,
    hashtagCount: analysis.hashtags.length,
    nowMs: options?.nowMs
  });

  const primaryMedia = post.media?.[0];
  const mediaKind: ContentMediaModalityReport['kind'] = primaryMedia
    ? primaryMedia.type
    : post.type === 'poll'
      ? 'poll'
      : post.type === 'link'
        ? 'link'
        : post.type === 'image' || post.type === 'video' || post.type === 'audio' || post.type === 'document'
          ? post.type
          : 'text';

  const mediaAnalysis = buildMediaModalityReport({
    mediaKind,
    count: post.media?.length || (mediaKind === 'text' ? 0 : 1),
    extractedMetadataTerms: mediaTerms,
    hasTextContext: rawContent.length > 0 || pollText.length > 0,
    hasCaptionsOrTranscript: Boolean(options?.captionsText || options?.transcriptText),
    hasVerifiedMultimodalLabels: Boolean(options?.multimodalLabels && options.multimodalLabels.length > 0)
  });

  const nowIso = new Date(options?.nowMs ?? Date.now()).toISOString();
  const signal: ContentSignal = {
    contentId: post.id,
    contentKind: 'post',
    contentType: post.type,
    authorId: post.authorId,
    circleId: post.groupId || 'public',
    categories: categories.slice(0, 15),
    topics: detectedTopics.slice(0, 20),
    publishedAt: post.createdAt || nowIso,
    viewsCount,
    likesCount,
    commentsCount,
    sharesCount,
    savesCount,
    hidesCount,
    reportsCount,
    videoCompletionsCount,
    qualityScore: scored.qualityScore,
    popularityScore: scored.popularityScore,
    decayScore: scored.decayScore,
    updatedAt: nowIso
  };

  return {
    contentId: post.id,
    contentKind: 'post',
    contentType: post.type,
    primaryTopic,
    secondaryTopics,
    topicDetails: analysis.details,
    hashtags: analysis.hashtags,
    hasHashtags: analysis.hashtags.length > 0,
    declaredCategory: options?.categoryHint || null,
    mediaAnalysis,
    qualityBreakdown: scored.qualityBreakdown,
    signal,
    analyzedAt: nowIso
  };
}

export function analyzeGroupPostContent(
  post: GroupPost,
  options?: ContentAnalysisExtraOptions
): ContentSignal {
  return buildGroupPostIntelligenceReport(post, options).signal;
}

export function buildCapsuleIntelligenceReport(
  capsule: Capsule,
  options?: ContentAnalysisExtraOptions
): ContentIntelligenceReport {
  const isDataUri = typeof capsule.contenu === 'string' && capsule.contenu.startsWith('data:');
  const rawBody =
    capsule.type === 'audio' || isDataUri ? '' : (capsule.contenu || '').trim();
  const lines = rawBody.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const leadingTitle = lines.length > 1 && lines[0].length <= 110 ? lines[0] : '';
  const bodyContent = leadingTitle ? lines.slice(1).join(' ') : rawBody;

  const mediaTerms = extractMeaningfulMediaTerms([
    capsule.media_name,
    capsule.media_url
  ]);
  const extraDescriptions = [
    capsule.media_name && !isDataUri ? '' : capsule.media_name || '',
    options?.altText || '',
    options?.captionsText || '',
    options?.transcriptText || '',
    mediaTerms.join(' '),
    ...(options?.multimodalLabels || [])
  ]
    .filter(Boolean)
    .join(' ');

  const effectiveCategoryHint = options?.categoryHint ?? capsule.circle_nom;
  const analysis = analyzeStructuredTextTopics({
    title: leadingTitle,
    body: bodyContent,
    description: extraDescriptions,
    hashtags: options?.multimodalLabels,
    categoryHint: effectiveCategoryHint
  });

  const mappedCategory = normalizeCategoryToTopic(effectiveCategoryHint);
  const detectedTopics = analysis.topics;
  const primaryTopic: InterestTopicId =
    detectedTopics[0] || mappedCategory || 'vie_quotidienne';
  const secondaryTopics = detectedTopics.filter((t) => t !== primaryTopic);
  const categories = mappedCategory
    ? Array.from(new Set([mappedCategory, primaryTopic, ...secondaryTopics]))
    : detectedTopics.length > 0
      ? detectedTopics
      : ['vie_quotidienne'];

  const viewsCount = Math.max(0, options?.viewsCount ?? 0);
  const likesCount = Math.max(0, options?.likesCount ?? 0);
  const commentsCount = Math.max(0, options?.commentsCount ?? 0);
  const sharesCount = Math.max(0, options?.sharesCount ?? 0);
  const savesCount = Math.max(0, options?.savesCount ?? 0);
  const hidesCount = Math.max(0, options?.hidesCount ?? 0);
  const reportsCount = Math.max(0, options?.reportsCount ?? 0);
  const videoCompletionsCount = Math.max(0, options?.videoCompletionsCount ?? 0);

  const scored = evaluateContentQualityAndAuthenticity({
    publishedAt: capsule.created_at || new Date().toISOString(),
    viewsCount,
    likesCount,
    commentsCount,
    sharesCount,
    savesCount,
    hidesCount,
    reportsCount,
    videoCompletionsCount,
    hasRichMedia: capsule.type !== 'texte',
    textSample: `${rawBody} ${mediaTerms.join(' ')}`.trim(),
    topicMatchCount: detectedTopics.length,
    hashtagCount: analysis.hashtags.length,
    nowMs: options?.nowMs
  });

  const mediaKind: ContentMediaModalityReport['kind'] =
    capsule.type === 'texte' ? 'text' : capsule.type;
  const mediaAnalysis = buildMediaModalityReport({
    mediaKind,
    count: capsule.type === 'texte' ? 0 : 1,
    extractedMetadataTerms: mediaTerms,
    hasTextContext: rawBody.length > 0,
    hasCaptionsOrTranscript: Boolean(options?.captionsText || options?.transcriptText),
    hasVerifiedMultimodalLabels: Boolean(options?.multimodalLabels && options.multimodalLabels.length > 0)
  });

  const nowIso = new Date(options?.nowMs ?? Date.now()).toISOString();
  const signal: ContentSignal = {
    contentId: capsule.id,
    contentKind: 'capsule',
    contentType: capsule.type,
    authorId: capsule.auteur_id,
    circleId: capsule.circle_id || 'public',
    categories: categories.slice(0, 15),
    topics: detectedTopics.slice(0, 20),
    publishedAt: capsule.created_at || nowIso,
    viewsCount,
    likesCount,
    commentsCount,
    sharesCount,
    savesCount,
    hidesCount,
    reportsCount,
    videoCompletionsCount,
    qualityScore: scored.qualityScore,
    popularityScore: scored.popularityScore,
    decayScore: scored.decayScore,
    updatedAt: nowIso
  };

  return {
    contentId: capsule.id,
    contentKind: 'capsule',
    contentType: capsule.type,
    primaryTopic,
    secondaryTopics,
    topicDetails: analysis.details,
    hashtags: analysis.hashtags,
    hasHashtags: analysis.hashtags.length > 0,
    declaredCategory: effectiveCategoryHint || null,
    mediaAnalysis,
    qualityBreakdown: scored.qualityBreakdown,
    signal,
    analyzedAt: nowIso
  };
}

export function analyzeCapsuleContent(
  capsule: Capsule,
  options?: ContentAnalysisExtraOptions
): ContentSignal {
  return buildCapsuleIntelligenceReport(capsule, options).signal;
}

export function foldEventIntoContentSignal(
  current: ContentSignal | null,
  event: AlgorithmEvent
): ContentSignal {
  const nowIso = event.timestamp || new Date().toISOString();
  const meta = event.metadata || {};
  const metaTopics = inferTopicsFromEvent(event);

  const next: ContentSignal = current
    ? { ...current, categories: [...(current.categories || [])], topics: [...(current.topics || [])] }
    : {
        contentId: event.targetId,
        contentKind: event.targetType === 'capsule' ? 'capsule' : 'post',
        contentType: typeof meta.contentType === 'string' ? meta.contentType.slice(0, 32) : 'text',
        authorId:
          typeof meta.authorId === 'string' && isValidFirestoreDocId(meta.authorId, 128)
            ? meta.authorId
            : event.userId,
        circleId: typeof meta.circleId === 'string' ? meta.circleId.slice(0, 128) : 'public',
        categories: metaTopics.length > 0 ? metaTopics : ['vie_quotidienne'],
        topics: metaTopics,
        publishedAt: typeof meta.publishedAt === 'string' ? meta.publishedAt : nowIso,
        viewsCount: 0,
        likesCount: 0,
        commentsCount: 0,
        sharesCount: 0,
        savesCount: 0,
        hidesCount: 0,
        reportsCount: 0,
        videoCompletionsCount: 0,
        qualityScore: 25,
        popularityScore: 0,
        decayScore: 1,
        updatedAt: nowIso
      };

  if (metaTopics.length > 0) {
    next.topics = Array.from(new Set([...(next.topics || []), ...metaTopics])).slice(0, 20);
    next.categories = Array.from(new Set([...next.categories, ...metaTopics])).slice(0, 15);
  }

  switch (event.eventType) {
    case 'post_view':
    case 'video_view':
      next.viewsCount = (next.viewsCount || 0) + 1;
      break;
    case 'post_like':
      next.likesCount = (next.likesCount || 0) + 1;
      break;
    case 'post_comment':
      next.commentsCount = (next.commentsCount || 0) + 1;
      break;
    case 'post_share':
      next.sharesCount = (next.sharesCount || 0) + 1;
      break;
    case 'post_save':
      next.savesCount = (next.savesCount || 0) + 1;
      break;
    case 'post_hide':
      next.hidesCount = (next.hidesCount || 0) + 1;
      break;
    case 'post_report':
      next.reportsCount = (next.reportsCount || 0) + 1;
      break;
    case 'video_completion':
      next.videoCompletionsCount = (next.videoCompletionsCount || 0) + 1;
      break;
    default:
      break;
  }

  const scores = computeContentScores({
    publishedAt: next.publishedAt,
    viewsCount: next.viewsCount || 0,
    likesCount: next.likesCount || 0,
    commentsCount: next.commentsCount || 0,
    sharesCount: next.sharesCount || 0,
    savesCount: next.savesCount || 0,
    hidesCount: next.hidesCount || 0,
    reportsCount: next.reportsCount || 0,
    videoCompletionsCount: next.videoCompletionsCount || 0,
    hasRichMedia: next.contentType !== 'text' && next.contentType !== 'texte'
  });

  next.qualityScore = scores.qualityScore;
  next.popularityScore = scores.popularityScore;
  next.decayScore = scores.decayScore;
  next.updatedAt = nowIso;

  return next;
}
