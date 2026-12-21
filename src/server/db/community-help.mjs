// Shared by startup and the standalone maintenance commands. Preserve existing editorial content.
const schema = [
  `
  CREATE TABLE IF NOT EXISTS community_rules (
    id INT PRIMARY KEY AUTO_INCREMENT,
    version VARCHAR(20) NOT NULL,
    title VARCHAR(200) NOT NULL,
    effective_date VARCHAR(10) NOT NULL,
    summary TEXT NOT NULL,
    body LONGTEXT NOT NULL,
    is_current BOOLEAN DEFAULT FALSE,
    created_by VARCHAR(36),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_current (is_current),
    INDEX idx_version (version)
  )
`,
  `
  CREATE TABLE IF NOT EXISTS community_rule_acknowledgments (
    id INT PRIMARY KEY AUTO_INCREMENT,
    user_id VARCHAR(36) NOT NULL,
    rule_version VARCHAR(20) NOT NULL,
    acknowledged_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_ack (user_id, rule_version),
    FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE,
    INDEX idx_user (user_id)
  )
`,
  `
  CREATE TABLE IF NOT EXISTS community_faq (
    id INT PRIMARY KEY AUTO_INCREMENT,
    category VARCHAR(100) NOT NULL,
    question VARCHAR(500) NOT NULL,
    answer LONGTEXT NOT NULL,
    sort_order INT DEFAULT 0,
    is_published BOOLEAN DEFAULT TRUE,
    created_by VARCHAR(36),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_category (category),
    INDEX idx_published (is_published)
  )
`,
  `
  CREATE TABLE IF NOT EXISTS community_glossary (
    id INT PRIMARY KEY AUTO_INCREMENT,
    term VARCHAR(200) NOT NULL,
    term_normalized VARCHAR(200) NOT NULL,
    category VARCHAR(100) NOT NULL,
    definition LONGTEXT NOT NULL,
    tradition_notes TEXT,
    related_terms JSON,
    is_published BOOLEAN DEFAULT TRUE,
    created_by VARCHAR(36),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_category (category),
    INDEX idx_term (term_normalized),
    INDEX idx_published (is_published)
  )
`
];

const rulesBody = `## 1. Respect All Paths

Spellful is home to practitioners of every tradition — Wicca, Traditional Witchcraft, Heathenry, Hellenism, Eclectic, Secular, and many more. No single path is more valid than another. Avoid claiming your practice is the only correct way, and never dismiss or belittle another member\'s spiritual beliefs.

## 2. No Gatekeeping

Every witch was a beginner once. Experienced practitioners are encouraged to share knowledge generously. Do not gatekeep access to information, tools, or community spaces based on experience level, tradition, or how someone identifies their practice.

## 3. Consent and Boundaries

Always obtain consent before performing spells, rituals, or energy work on behalf of another person. Respect when someone declines or sets a boundary. This applies to both magical workings and personal interactions in the community.

## 4. No Harassment or Discrimination

Harassment of any kind is not tolerated. This includes targeted messages, pile-ons, doxxing, threats, and persistent unwanted contact. Discrimination based on race, ethnicity, gender, gender identity, sexual orientation, disability, religion, age, or body size will result in immediate removal.

## 5. Privacy

Do not share another member\'s personal information without their explicit consent. This includes real names, locations, photos, or any identifying details they have not chosen to make public. Respect the privacy settings members have chosen on their profiles.

## 6. Responsible Sharing

Share information thoughtfully. Clearly distinguish personal experience from established practice. When sharing health, medical, or safety-related information, encourage members to consult qualified professionals. Do not present personal gnosis as universal fact.

## 7. No Scams or Predatory Behaviour

Do not solicit money, payment, or personal information from other members under the guise of spiritual services, readings, or spells. Paid services must be disclosed clearly and honestly. Report any member who pressures others for payment or personal details.

## 8. Cultural Sensitivity

Be mindful of practices that originate in specific cultural or religious traditions. Engage with closed practices respectfully and educate yourself before adopting elements from traditions not your own. Discussions about cultural appropriation are welcome when conducted respectfully.

## 9. Safe Practices

When sharing spells, rituals, or herbal information, include relevant safety notes. Do not encourage practices that could cause physical, psychological, or spiritual harm. If you are concerned about a member's wellbeing, use the report function or contact a moderator privately.

## 10. No Spam

Do not post repetitive, off-topic, or promotional content. Self-promotion is permitted in designated spaces only. Automated posting, link farming, and unsolicited advertising will result in removal.

---

*Violations of this Code may result in content removal, temporary suspension, or permanent removal from the community depending on severity. Moderators apply these rules with context and good judgement. If you believe a moderation decision was made in error, you may submit an appeal.*`;

const rulesSummary = 'Our community is built on respect, curiosity, and the shared love of witchcraft and spiritual practice. These rules exist to keep Spellful a welcoming, safe space for practitioners of all paths and experience levels.';

const glossaryRows = [
  ['Altar', 'altar', 'General Witchcraft', 'A dedicated surface or space used for magical workings, ritual, and devotion. An altar typically holds tools, symbols, and offerings meaningful to the practitioner. Altars may be permanent or temporary and can be arranged according to tradition, personal preference, or the purpose of a working.', 'Altar arrangements vary widely between traditions. Some traditions prescribe specific tool placements; others leave arrangement entirely to the practitioner.', ['ritual', 'tools', 'sacred space']],
  ['Book of Shadows', 'book of shadows', 'General Witchcraft', 'A personal journal or record book in which a witch documents spells, rituals, correspondences, dreams, and magical experiences. Originally associated with Wicca, the term is now used broadly across many traditions. The digital equivalent on Spellful is called the Grimoire.', 'In traditional Wicca, the Book of Shadows was often copied by hand from a teacher. Many modern practitioners use the terms Book of Shadows and Grimoire interchangeably, though some distinguish between them.', ['grimoire', 'journal', 'spellwork']],
  ['Casting a Circle', 'casting a circle', 'General Witchcraft', 'The practice of creating a sacred, protected space for magical work by ritually defining a boundary, often visualised as a sphere of energy. Circles are cast before rituals and closed afterwards. Methods vary by tradition and may involve calling the quarters, invoking deities, or using physical tools such as a wand or athame.', null, ['ritual', 'sacred space', 'quarters']],
  ['Correspondences', 'correspondences', 'General Witchcraft', 'The symbolic associations between objects, colours, numbers, planets, days, herbs, crystals, and other elements used in magical practice. Correspondences help practitioners select appropriate ingredients and timing for spells and rituals. For example, rose quartz corresponds to love, and Friday corresponds to Venus.', 'Correspondence systems vary between traditions and individual practitioners. What works for one witch may differ from another. Personal experience and intuition are valid alongside traditional systems.', ['sympathetic magic', 'herbs', 'crystals']],
  ['Grounding', 'grounding', 'General Witchcraft', 'The practice of connecting one\'s energy to the earth to stabilise, centre, and release excess magical energy after a working. Grounding techniques include visualisation, physical contact with the earth, eating, and breathwork. It is considered an important practice before and after ritual to maintain energetic balance.', null, ['centering', 'energy work', 'ritual']],
  ['Intention', 'intention', 'General Witchcraft', 'The focused purpose or goal behind a magical working. Setting a clear intention is considered fundamental to effective spellwork across most traditions. Intention directs energy toward a specific outcome and distinguishes magical action from mundane action.', null, ['spellwork', 'manifestation', 'focus']],
  ['Manifestation', 'manifestation', 'General Witchcraft', 'The process of bringing a desired outcome into physical reality through focused intention, energy, and action. Manifestation practices vary widely and may include spellwork, visualisation, affirmation, and aligned mundane action. Many practitioners emphasise that magical work should be accompanied by practical steps toward the goal.', null, ['intention', 'spellwork', 'law of attraction']],
  ['Sabbat', 'sabbat', 'General Witchcraft', 'One of eight seasonal festivals observed in Wicca and many modern pagan traditions, marking the turning points of the Wheel of the Year. The eight sabbats are Samhain, Yule, Imbolc, Ostara, Beltane, Litha, Lughnasadh, and Mabon. Each sabbat celebrates a point in the solar cycle and is associated with specific themes, deities, and practices.', 'Sabbat names and practices vary between traditions. Some practitioners observe all eight; others focus on a subset. The specific dates may differ slightly by hemisphere.', ['wheel of the year', 'ritual', 'seasonal magic']],
  ['Sigil', 'sigil', 'General Witchcraft', 'A symbol created and charged with magical intention. Sigils may be drawn, carved, or visualised and are used to represent and focus a specific desire or intention. Methods of creation include combining letters of an intention statement, automatic drawing, and geometric construction.', null, ['intention', 'symbol magic', 'spellwork']],
  ['Cartomancy', 'cartomancy', 'Divination', 'Divination using a deck of cards. While tarot is the most widely known form, cartomancy also includes oracle cards, playing cards, and other card-based systems. Each system uses different imagery and interpretive frameworks.', null, ['tarot', 'oracle cards', 'divination']],
  ['Oracle Cards', 'oracle cards', 'Divination', 'A card-based divination system that differs from tarot in that it does not follow a fixed structure. Oracle decks are created by individual authors and artists and may use any theme, imagery, or interpretive system. They are often considered more intuitive and accessible than tarot for beginners.', null, ['tarot', 'cartomancy', 'divination']],
  ['Pendulum', 'pendulum', 'Divination', 'A weighted object suspended on a cord or chain used for divination and dowsing. The pendulum is held still and questions are asked; the direction of movement (swing or rotation) is interpreted as yes, no, or uncertain. Pendulums are also used to locate objects, check energy, and communicate with guides.', null, ['dowsing', 'divination', 'energy work']],
  ['Scrying', 'scrying', 'Divination', 'A divination practice involving gazing into a reflective or translucent surface to receive visions or impressions. Common scrying surfaces include mirrors, crystal balls, water, fire, and smoke. Scrying is considered a meditative practice that opens the intuitive mind to symbolic imagery.', null, ['divination', 'mirror magic', 'vision']],
  ['Tarot', 'tarot', 'Divination', 'A card-based divination system consisting of 78 cards divided into the Major Arcana (22 cards representing archetypal themes) and the Minor Arcana (56 cards divided into four suits). Tarot is used for insight, reflection, and guidance rather than prediction. Interpretations draw on symbolism, intuition, and the reader\'s relationship with the cards.', 'Tarot originated in 15th-century Europe as a card game before being adopted for divination. Many different decks and traditions exist. Some practitioners follow traditional Rider-Waite-Smith meanings; others develop entirely personal interpretive systems.', ['cartomancy', 'major arcana', 'minor arcana']],
  ['Dark Moon', 'dark moon', 'Moon Magic', 'The phase immediately before the new moon when the moon is not visible in the sky. The dark moon is associated with rest, introspection, shadow work, banishing, and releasing what no longer serves. Some practitioners distinguish the dark moon from the new moon and use each for different workings.', 'The terms dark moon and new moon are sometimes used interchangeably, though many practitioners distinguish them. The dark moon is the final days of the waning cycle; the new moon is the first visible crescent.', ['new moon', 'moon phases', 'shadow work']],
  ['Full Moon', 'full moon', 'Moon Magic', 'The lunar phase when the moon appears fully illuminated. The full moon is associated with heightened energy, completion, manifestation, charging tools, and releasing what no longer serves. Many practitioners consider the full moon the most powerful time for magical workings.', null, ['moon phases', 'esbat', 'charging']],
  ['Lunar Cycle', 'lunar cycle', 'Moon Magic', 'The approximately 29.5-day cycle of the moon through its phases: new moon, waxing crescent, first quarter, waxing gibbous, full moon, waning gibbous, last quarter, and waning crescent. Each phase is associated with different magical energies and intentions. Tracking the lunar cycle is a foundational practice in many witchcraft traditions.', null, ['moon phases', 'new moon', 'full moon']],
  ['New Moon', 'new moon', 'Moon Magic', 'The lunar phase when the moon is not visible or appears as a thin crescent. The new moon is associated with new beginnings, setting intentions, planting seeds, and initiating new projects. It is considered an auspicious time for spells related to growth, attraction, and fresh starts.', null, ['lunar cycle', 'moon phases', 'intention']],
  ['Waning Moon', 'waning moon', 'Moon Magic', 'The phase of the lunar cycle after the full moon as the visible illumination decreases toward the new moon. The waning moon is associated with releasing, banishing, letting go, breaking habits, and clearing away what no longer serves. Workings for decrease, removal, and endings are traditionally performed during this phase.', null, ['lunar cycle', 'banishing', 'releasing']],
  ['Waxing Moon', 'waxing moon', 'Moon Magic', 'The phase of the lunar cycle from the new moon to the full moon as the visible illumination increases. The waxing moon is associated with growth, attraction, building, and drawing things toward you. Spells for increase, abundance, and new beginnings are traditionally performed during this phase.', null, ['lunar cycle', 'attraction', 'growth']],
  ['Cleansing', 'cleansing', 'Herbs & Plants', 'The practice of removing negative, stagnant, or unwanted energy from a person, object, or space. Cleansing methods include smoke cleansing with herbs, sound, salt, water, and visualisation. Cleansing is often performed before ritual, when moving into a new space, or when energy feels heavy or stagnant.', 'The term smudging specifically refers to Indigenous North American ceremonial practices and is considered a closed practice by many Indigenous communities. Practitioners outside those traditions are encouraged to use the term smoke cleansing and to work with herbs from their own cultural heritage or that are not considered sacred to closed traditions.', ['smoke cleansing', 'purification', 'energy work']],
  ['Green Witchcraft', 'green witchcraft', 'Herbs & Plants', 'A nature-based practice centred on working with plants, herbs, the earth, and the natural world. Green witches typically develop deep knowledge of plant properties, herbal medicine, and the magical uses of botanicals. The practice emphasises a close relationship with the land and seasonal cycles.', null, ['hedge witchcraft', 'herbalism', 'nature magic']],
  ['Smoke Cleansing', 'smoke cleansing', 'Herbs & Plants', 'The practice of burning herbs, resins, or wood to produce smoke used to cleanse a person, object, or space of negative or stagnant energy. Common herbs used include rosemary, lavender, cedar, and mugwort. Smoke cleansing is distinct from smudging, which refers specifically to Indigenous ceremonial practices.', 'Practitioners are encouraged to use herbs from their own cultural heritage or that are widely cultivated rather than wildcrafted sacred plants. White sage, for example, is considered sacred by many Indigenous communities and is also at risk from overharvesting.', ['cleansing', 'herbs', 'purification']],
  ['Charging', 'charging', 'Crystals', 'The practice of infusing a crystal, tool, or object with energy or intention. Common charging methods include placing objects in moonlight or sunlight, burying in earth, using sound, breath, or visualisation. Charging is often performed after cleansing to programme an object for a specific purpose.', null, ['crystals', 'cleansing', 'intention']],
  ['Crystal Grid', 'crystal grid', 'Crystals', 'An arrangement of crystals in a geometric pattern used to amplify and direct energy toward a specific intention. Grids typically include a central stone, surrounding stones, and may be placed on a sacred geometry template. The arrangement is activated by connecting the stones with intention or a wand.', null, ['crystals', 'sacred geometry', 'intention']],
  ['Banishing', 'banishing', 'Spellwork', 'Magical work intended to remove, repel, or send away unwanted energies, influences, habits, or entities. Banishing spells are typically performed during the waning moon. Common banishing methods include burning written intentions, black candle magic, and cord cutting.', null, ['cord cutting', 'waning moon', 'protection']],
  ['Candle Magic', 'candle magic', 'Spellwork', 'A form of spellwork using candles as the primary magical tool. Candle colour, carving, anointing with oils, and burning time are all used to focus and direct intention. Candle magic is considered one of the most accessible and widely practised forms of spellwork.', null, ['spellwork', 'correspondences', 'intention']],
  ['Cord Cutting', 'cord cutting', 'Spellwork', 'A ritual or visualisation practice used to sever energetic ties to a person, situation, habit, or emotion that no longer serves. Cord cutting may involve physically cutting a cord or ribbon while visualising the energetic connection dissolving. It is often used to support healing after relationships end or to release unhealthy attachments.', null, ['banishing', 'releasing', 'healing magic']],
  ['Protection Magic', 'protection magic', 'Spellwork', 'Magical workings intended to shield, ward, or protect a person, space, or object from harm, negative energy, or unwanted influences. Protection methods include wards, shields, protective sachets, amulets, and boundary-setting rituals. Protection magic is one of the most widely practised forms of spellwork across traditions.', null, ['warding', 'amulet', 'banishing']],
  ['Shadow Work', 'shadow work', 'Energy Work', 'A psychological and spiritual practice of exploring and integrating the unconscious or repressed aspects of the self, often called the shadow. Shadow work draws on Jungian psychology and is used in many witchcraft traditions to promote self-awareness, healing, and personal growth. It may involve journalling, tarot, meditation, and ritual.', null, ['inner work', 'healing', 'psychology']],
  ['Aura', 'aura', 'Energy Work', 'The energetic field surrounding a living being, often described as layers of light or colour that reflect physical, emotional, mental, and spiritual states. Aura reading is a form of psychic perception used to assess a person\'s energy. Aura cleansing practices aim to clear and strengthen this field.', null, ['energy work', 'chakras', 'psychic ability']],
];

const faqRows = [
  ["Getting Started", "What is Spellful?", "Spellful is a community for witches, pagans and spiritual seekers. Read public posts, follow members and take part in shared practices.", 1],
  ["Getting Started", "Where do I start?", "Browse Home and open a Spark to read the conversation. Sign in to choose interests, follow people and post your own Spark.", 2],
  ["Getting Started", "Where are my personal tools?", "Open Command Center from Home for your daily horoscope and personal tools. Profile also links to your horoscope and Grimoire.", 3],
  ["Getting Started", "Do I need Spellful Plus?", "You can post, follow people and save posts for free. Plus offers optional profile customization.", 4],
  ["Community Features", "What is My Coven?", "Coven brings together your friends, invitations, messages and circles. Open a member profile to send a friend request.", 1],
  ["Community Features", "How do I find people?", "Open Discover and choose People. Save your interests for suggestions, then visit a profile to follow someone.", 2],
  ["Community Features", "How do the Home feeds work?", "Home shows public posts, newest first. For You suggests conversations. Following includes people you follow, Coven friends and your own posts. Friends shows posts from accepted Coven connections.", 3],
  ["Community Features", "How do I post a Spark?", "Tap Create, write a post and tap Post. Public posts from public profiles appear on Home for everyone, including visitors. Choose Coven only to share with friends. To start a forum discussion, open a forum first.", 4],
  ["Community Features", "How do I join a circle?", "Open Coven Circles, search by name and tap Join. Public circle discussions are readable by visitors. Use a private group in Messages for private conversations.", 5],
  ["Community Features", "How do I schedule a gathering?", "With a public profile, open Coven Circles and tap Host. Add a time to include an RSVP poll. Leave private addresses and contact details out of the public invitation.", 6],
  ["Community Features", "Are weekly ritual checkmarks public?", "Checkmarks stay on your device. Other people only see the replies you decide to publish in the shared discussion.", 7],
  ["Community Features", "Where are my saved posts?", "Open Profile, then My Grimoire, to find your saved posts.", 8],
  ["Privacy & Safety", "How do I report something?", "Open the menu on the post, reply or member profile and choose Report. Pick a reason and send it to the moderation team. For help contact support@spellful.com.", 1],
  ["Privacy & Safety", "How do I block someone?", "Visit the member profile and choose Block. Blocking removes Coven connections and prevents direct contact. Public posts can still be read while signed out.", 2],
  ["Privacy & Safety", "What should I keep private?", "Keep addresses, passwords, verification codes and financial details out of posts and messages. Report anyone who pressures you for money or personal details.", 3],
  ["Privacy & Safety", "How do I control who sees my profile?", "Open Profile, find Profile Visibility and choose public, Coven or private. Review your other settings in the Privacy tab.", 4],
  ["Technical", "Why can’t I post?", "Verify your email and choose a username. Check your profile and audience settings. If you still need help, contact support@spellful.com.", 1],
  ["Technical", "How do I delete my account?", "Open Profile, then Privacy, to request deletion. You can cancel during the 30-day grace period.", 2],
  ["Technical", "Can I export my data?", "Open Profile, choose Privacy and select Download my data.", 3],
];

export async function initializeCommunityHelp(connection) {
  for (const statement of schema) await connection.execute(statement);
  // Serialize concurrent first starts. Even unpublished rows belong to moderators.
  const [[lock]] = await connection.query(
    "SELECT GET_LOCK(CONCAT('help:', LEFT(DATABASE(), 55)), 15) AS acquired"
  );
  if (Number(lock.acquired) !== 1) throw new Error('Community help initialization is busy');
  try {
    await connection.beginTransaction();
    const [[existing]] = await connection.query(`
      SELECT EXISTS(SELECT 1 FROM community_rules) AS rules,
             EXISTS(SELECT 1 FROM community_faq) AS faq,
             EXISTS(SELECT 1 FROM community_glossary) AS glossary`);
    if (!existing.rules) {
      await connection.execute(
        `INSERT INTO community_rules (version,title,effective_date,summary,body,is_current)
         VALUES ('1.0','Spellful Community Code','2026-11-25',?,?,TRUE)`,
        [rulesSummary, rulesBody]
      );
    }
    if (!existing.faq) {
      await connection.query('INSERT INTO community_faq (category,question,answer,sort_order) VALUES ?', [faqRows]);
    }
    if (!existing.glossary) {
      const rows = glossaryRows.map(([term, key, category, definition, notes, related]) =>
        [term, key, category, definition, notes ?? null, JSON.stringify(related)]);
      await connection.query(
        'INSERT INTO community_glossary (term,term_normalized,category,definition,tradition_notes,related_terms) VALUES ?', [rows]
      );
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    await connection.query("SELECT RELEASE_LOCK(CONCAT('help:', LEFT(DATABASE(), 55)))");
  }
}
