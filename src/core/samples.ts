import type { Resource } from "./types/workspace";
export const STANDARDS = Array.from({ length: 12 }, (_, index) => `Class ${index + 1}`);
export const SUBJECTS = [
  "Natural Science",
  "Physical Science",
  "Social Science",
  "English",
  "Malayalam",
  "Mathematics",
];
export const SAMPLES: Resource[] = [
  {
    id: "sample-1",
    title: "The cell: structure & functions",
    subject: "Natural Science",
    standard: "Class 8",
    language: "en",
    updatedAt: "2026-12-01",
    sample: true,
    content:
      "The cell is the basic structural and functional unit of life. All living organisms are made of cells. Unicellular organisms consist of a single cell, while multicellular organisms consist of many cells.\n\nThe cell membrane controls the movement of substances into and out of the cell. The cytoplasm is a jelly-like substance where many chemical reactions occur. The nucleus contains genetic material and controls cellular activities.\n\nPlant cells have a cell wall, chloroplasts and a large central vacuole. Chloroplasts contain chlorophyll, which helps plants make food through photosynthesis. Animal cells do not have a cell wall or chloroplasts.\n\nLearning outcomes: Identify major cell organelles. Compare plant and animal cells. Explain the functions of the cell membrane, nucleus and chloroplasts.",
  },
  {
    id: "sample-2",
    title: "ജീവന്റെ അടിസ്ഥാന ഘടകങ്ങൾ",
    subject: "Natural Science",
    standard: "Class 8",
    language: "ml",
    updatedAt: "2026-12-01",
    sample: true,
    content:
      "കോശം ജീവന്റെ അടിസ്ഥാന ഘടനാപരവും പ്രവർത്തനപരവുമായ ഘടകമാണ്. എല്ലാ ജീവികളും കോശങ്ങളാൽ നിർമ്മിതമാണ്. ഏകകോശ ജീവികളിൽ ഒരു കോശവും ബഹുകോശ ജീവികളിൽ അനേകം കോശങ്ങളും കാണപ്പെടുന്നു.\n\nകോശസ്തരം കോശത്തിലേക്കും പുറത്തേക്കുമുള്ള പദാർത്ഥങ്ങളുടെ സഞ്ചാരം നിയന്ത്രിക്കുന്നു. കോശദ്രവ്യത്തിൽ വിവിധ രാസപ്രവർത്തനങ്ങൾ നടക്കുന്നു. മർമ്മം കോശത്തിന്റെ പ്രവർത്തനങ്ങളെ നിയന്ത്രിക്കുന്നു.\n\nസസ്യകോശങ്ങളിൽ കോശഭിത്തിയും ഹരിതകണങ്ങളും വലിയ ഫേനവും കാണപ്പെടുന്നു. ഹരിതകണങ്ങളിൽ അടങ്ങിയിരിക്കുന്ന ഹരിതകം പ്രകാശസംശ്ലേഷണത്തിന് സഹായിക്കുന്നു. ജന്തുകോശങ്ങളിൽ കോശഭിത്തിയും ഹരിതകണങ്ങളും കാണപ്പെടുന്നില്ല.",
  },
  {
    id: "sample-3",
    title: "Motion and the laws of motion",
    subject: "Physical Science",
    standard: "Class 9",
    language: "en",
    updatedAt: "2026-11-30",
    sample: true,
    content:
      "Motion is a change in the position of an object with time relative to a reference point. Speed is the distance travelled per unit time. Velocity is displacement per unit time and includes direction. Acceleration is the rate of change of velocity.\n\nNewton’s first law states that an object remains at rest or in uniform motion unless acted upon by an external unbalanced force. Inertia is the tendency of an object to resist a change in its state of motion. Newton’s second law relates force to mass and acceleration: F = ma. Newton’s third law states that every action has an equal and opposite reaction.\n\nA passenger moves forward when a moving bus stops suddenly because of inertia. A rocket moves upward by pushing gases downward. These examples connect the laws of motion to everyday life.",
  },
  {
    id: "sample-4",
    title: "The French Revolution",
    subject: "Social Science",
    standard: "Class 10",
    language: "en",
    updatedAt: "2026-11-29",
    sample: true,
    content:
      "The French Revolution began in 1789. French society was divided into three estates: the clergy, the nobility and the third estate. The third estate carried much of the tax burden while the privileged estates enjoyed exemptions.\n\nEconomic hardship, social inequality and Enlightenment ideas contributed to the revolution. The storming of the Bastille on 14 July 1789 became a symbol of resistance to royal authority. The Declaration of the Rights of Man and of the Citizen affirmed liberty and equality.\n\nThe revolution challenged absolute monarchy and promoted the ideals of liberty, equality and fraternity. Its ideas influenced democratic movements across the world.",
  },
  {
    id: "sample-5",
    title: "Poetry: imagery & appreciation",
    subject: "English",
    standard: "Class 9",
    language: "en",
    updatedAt: "2026-11-28",
    sample: true,
    content:
      "Imagery is descriptive language that appeals to the senses. Visual imagery helps the reader picture a scene, while auditory imagery suggests sounds. A simile compares two things using like or as. A metaphor makes a direct comparison between unlike things.\n\nPersonification gives human qualities to non-human things. Alliteration is the repetition of initial consonant sounds in nearby words. Rhythm and rhyme contribute to the musical quality of a poem.\n\nTo appreciate a poem, identify its central theme, speaker and tone. Support interpretations with examples from the text. Explain how images and figures of speech contribute to the meaning of the poem.",
  },
  {
    id: "sample-6",
    title: "ത്രികോണങ്ങൾ: അടിസ്ഥാന ആശയങ്ങൾ",
    subject: "Mathematics",
    standard: "Class 8",
    language: "ml",
    updatedAt: "2026-11-27",
    sample: true,
    content:
      "മൂന്ന് വശങ്ങളും മൂന്ന് കോണുകളും ഉള്ള ബഹുഭുജമാണ് ത്രികോണം. ഒരു ത്രികോണത്തിലെ ആന്തരിക കോണുകളുടെ തുക നൂറ്റി എൺപത് ഡിഗ്രിയാണ്.\n\nമൂന്ന് വശങ്ങളും തുല്യമായ ത്രികോണമാണ് സമഭുജ ത്രികോണം. രണ്ട് വശങ്ങൾ തുല്യമായ ത്രികോണമാണ് സമപാർശ്വ ത്രികോണം. മൂന്ന് വശങ്ങളും വ്യത്യസ്തമായ ത്രികോണമാണ് വിഷമഭുജ ത്രികോണം.\n\nഒരു കോണം തൊണ്ണൂറ് ഡിഗ്രിയായ ത്രികോണമാണ് മട്ടത്രികോണം. ത്രികോണങ്ങളുടെ വശങ്ങളും കോണുകളും താരതമ്യം ചെയ്ത് അവയെ വർഗീകരിക്കാം.",
  },
];
