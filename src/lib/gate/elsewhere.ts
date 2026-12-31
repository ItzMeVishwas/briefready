/**
 * Things a message names that are not this job: somebody else does them, they are done already, they stay the way they
 * are, or another product or supplier offers them. Every pattern reads normalised text, the words before or after a quote.
 */
const HERE = "\\s*\\)?(?:[.,;!?\\n]|$| (?:and|but|so|from)(?![\\p{L}]))";
const ON_OUR_OWN = "(?:ourselves|myself|themselves|in-?house|internally|separately|on our (?:own|side|end))";
const IT = "(?: (?:it|that|this|them|those|these))?";
/** One to four words that name somebody. "Like my competitor is doing" and "that customers are making" name no helper. */
const JOINS = "(?:like|as|that|which|who|where|when|while|and|or|so|for|because|since|if|to|with|we|i|customers?|clients?|users?|visitors?|guests?|members?|students?|patients?|competitors?|people|they|websites?|sites?|apps?|system|bot|form|page)";
const SOMEBODY = `(?:(?!${JOINS}(?![\\p{L}]))[\\p{L}'-]+ ){1,4}?`;
const DOING = "(?:doing|handling|bringing|making|managing|arranging|supplying|printing|taking care of|looking after|organi[sz]ing|sorting(?: out)?|cooking|baking|building|designing|writing|setting up|putting together|buying|ordering)";
const DOES = "(?:do|handle|manage|sort(?: out)?|arrange|organi[sz]e|take care of|look after|deal with|print|cook|bake|buy|make|supply|provide|bring)";

const MADE = "(?:did|done|made|designed|drew|drawn|wrote|written|built|created|painted|printed|shot|filmed|recorded|ordered|bought|sorted(?: out)?)";
const after = (...ways: string[]) => new RegExp(`^,? \\(?(?:${ways.join("|")})`, "u");
const DONE_BY_OTHERS = after(
  // "The logo has already been designed", "was painted by a friend"
  `(?:has|have|was|were) already (?:been )?${MADE}`,
  `(?:has|have) been ${MADE} (?:already|by (?:my|our|his|her|an?) )`,
  `(?:was|were) ${MADE} by (?:my|our|his|her|an?) `,
  // "Painting our builder is doing", "the balloons my sister in law is bringing"
  `${SOMEBODY}(?:is|are|will be) (?:already )?${DOING}${IT}(?: ${ON_OUR_OWN})?${HERE}`,
  // "Printing we will manage". "A blog we can manage ourselves" is a wish, so "can" takes only what is made once.
  `(?:we|i)(?:'ll| will) ${DOES}${IT}(?: ${ON_OUR_OWN})?${HERE}`,
  `(?:we|i) can (?:do|get|make|print|cook|bake|buy|arrange|shoot)(?: (?:done|made|printed|sorted|it|that|them))? ${ON_OUR_OWN}(?![\\p{L}])`,
  `(?:we|i) (?:already )?(?:do|handle|manage|make|print)${IT} ${ON_OUR_OWN}(?![\\p{L}])`,
  // "Is handled internally", "has been done by the last agent". "Handled by Razorpay" is how it should work.
  `(?:is|are|was|were|has been|have been|is being|are being) (?:already |all |now )?(?:done|handled|sorted|covered|ordered|booked|taken care of|arranged|organi[sz]ed|dealt with|looked after|bought|printed|finished)(?: (?:already|${ON_OUR_OWN}))?(?: by (?:us|me|someone else|(?:the|our|my|another) [\\p{L} -]+?))?${HERE}`,
);
const HELPER = `(?<![\\p{L}])(?:my|our) ${SOMEBODY}`;
const ALL_THE = "(?:(?:the|our|my|all|all the|all of the) )?";
const OTHERS_DO = new RegExp(`(?:${HELPER}(?:is|are|will be) (?:already )?${DOING}|${HELPER}(?:will|'ll) ${DOES}|(?<![\\p{L}])(?:we|i)(?:'ll| will) (?!make |provide |bring )${DOES}) ${ALL_THE}$`, "u");

const STAYS = after(
  "(?:(?:can|should|will|must|to) )?(?:stays?|remains?) (?:(?:just|exactly|pretty much) )?(?:(?:as|how|the way) (?:it|they)(?: (?:is|are|was|were)|'s|'re)|as[- ]is|(?:the same|unchanged|untouched)(?=\\s*(?:[.,;!?\\n]|$))|in (?:english|portuguese|spanish|french|german|italian|dutch|hindi|marathi|tamil|telugu|kannada|malayalam|bengali|gujarati|punjabi|urdu|arabic|chinese|japanese|russian|polish)(?![\\p{L}]))",
  "(?:we|i)(?:'re|'m| are| am) (?:(?:really|very|quite|totally) )?(?:happy|fine|ok|okay) with(?=\\s*(?:[.,;!?\\n]|$)| (?:as|how|the way|so|and)(?![\\p{L}]))",
  "(?:is|are|looks?|works?) (?:fine|good|great|perfect|ok|okay|well) (?:as|how|the way) (?:it|they) (?:is|are)(?![\\p{L}])",
);
/** "My cousin did our logo already": without the "already" it could be the old one they want replaced. */
const MADE_ALREADY = new RegExp(`(?:${HELPER}(?:has |have )?already ${MADE}|(?<![\\p{L}])(?:we|i)(?: have|'ve)? already ${MADE}) ${ALL_THE}$`, "u");
const MADE_BY = new RegExp(`${HELPER}(?:has |have )?${MADE} ${ALL_THE}$`, "u");
/** "The logo is done but needs redrawing" is a job after all. */
const STILL_TO_DO = /(?<![\p{L}])(?:needs?|want|please|should|must|fix|replace|improve|update|refresh|revamp|upgrade|change|re-?(?:do|draw|design|build|write|make|brand|vamp)[\p{L}]*)(?![\p{L}])/u;
/** "A page our agency is building" was asked for in the same breath only if an article opens it: "we need a blog we will manage". */
const ASKED_FOR = /(?<![\p{L}])(?:an?|some|new|need|want|build|create|add|include|with)\s+$/u;

/** "Reply to comments (we do this in-house)", quoted as one line. */
const DONE_INSIDE = new RegExp(`\\((?:we|i) (?:already )?(?:do|handle|manage|make|print|have)${IT} (?:already|${ON_OUR_OWN})\\)`, "u");

/** Whether somebody else takes care of these words, or nothing is to happen with them. */
export const isTakenCareOf = (before: string, quote: string, rest: string): boolean => {
  if (OTHERS_DO.test(before) || DONE_INSIDE.test(quote)) return true;
  if (!STILL_TO_DO.test(rest) && (MADE_ALREADY.test(before) || (MADE_BY.test(before) && /^ already(?![\p{L}])/u.test(rest)))) return true;
  if (ASKED_FOR.test(before) || /^(?:an?|some|new) /u.test(quote) || STILL_TO_DO.test(rest)) return false;
  return DONE_BY_OTHERS.test(rest) || STAYS.test(rest);
};

const OWN_WORDS =
  "(?:It|He|She|This|That|The|These|Those|My|Our|We|They|You|I|Everyone|Everybody|Nobody|There|Each|Every|What|Which|Who|Website|Site|App|Page|Client|Customer|Admin|Team|Home|Homepage|User|Users|Staff|Someone|If|When)";
/** "Rover has reviews and tipping, and honestly that's why our clients left it": the name of a product opens the sentence. */
const ITS_NAME = new RegExp(`^\\s*(?:(?:And|But|Also|Now|Currently),? )?(?!${OWN_WORDS}(?![\\p{L}]))\\p{Lu}[\\p{L}\\p{N}.&'\u2019-]*(?: \\p{Lu}[\\p{L}\\p{N}.&'\u2019-]*){0,2} (?:already |also )?(?:has|does|offers|comes with|gives (?:you|us)|includes|charges)(?![\\p{L}])`, "u");
/** What people say about a product they do not want. */
const NOT_FOR_THEM =
  /(?<![\p{L}])(?:left(?: it| them)?(?=\s*(?:[.,;!?\n]|$))|leaving (?:it|them)|too (?:much|expensive|pricey|costly|complicated|big)|overkill|overpriced|clunky|hate[sd]?|(?:a|per) month|we (?:only|barely|hardly) use|i use maybe)(?![\p{L}])/iu;
/** "I was quoted for hosting and a CRM by another developer" */
const QUOTED_BY_OTHERS = /(?<![\p{L}])(?:was|were|got|been) quoted(?![\p{L}]).*(?<![\p{L}])(?:elsewhere|by (?:another|a different|some|an? (?:agency|developer|designer|freelancer|company|studio)|the (?:last|other|previous)))(?![\p{L}])/iu;
/** Whether the whole sentence speaks of another product or supplier. It reads the message as written, because a name needs its capital. */
export const isAboutAnother = (sentence: string): boolean =>
  QUOTED_BY_OTHERS.test(sentence) || (ITS_NAME.test(sentence) && NOT_FOR_THEM.test(sentence) && !STILL_TO_DO.test(sentence.toLowerCase()));

const PAID_THEN = /(?<![\p{L}])last (?:year|month|time|summer|winter|spring|autumn|season),? (?:we|i) (?:paid|spent|were charged|budgeted)(?: [\p{L}]+){0,3} $/u;
const PAID = /(?<![\p{L}])(?:we|i) (?:paid|spent)(?: (?:around|about|roughly|them|him|her|only))* $/u;
const FOR_THE_LAST = /^ (?:for (?:it|this|that|the (?:last|old|previous|first) [\p{L}]+)|last (?:year|time|month)|back then|before)(?![\p{L}])/u;
/** "Last year we paid 40,000 for this" is history, not this year's budget. */
export const isPastPrice = (before: string, rest: string): boolean => PAID_THEN.test(before) || (PAID.test(before) && FOR_THE_LAST.test(rest));

const SAID = /(?<![\p{L}])(?:i|we) (?:first |originally |initially )?(?:said|asked for|mentioned|agreed on|wanted|ordered) $/u;
const NOW_SAYS = /[,;.]? ?(?:but |and |no,? )?(?:let'?s|please|can we|we can|we'd rather|i'd rather|actually)(?: just)? (?:make (?:it|that)|change (?:it|that)|go (?:with|for|down|up)|do) (?:to )?[\p{L}\p{N}]|(?<![\p{L}])but now(?![\p{L}])/u;
/** "I said 5 posts a week, let's make it 3" */
export const isReplaced = (before: string, rest: string): boolean => SAID.test(before) && NOW_SAYS.test(rest);
