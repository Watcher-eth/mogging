// Generated from mogging-mobile/src/data/courses.ts by scripts/sync-original-courses.ts.
const katePhotoBase = "https://cdn.shopify.com/s/files/1/0772/3129/2701/files/";

export const kateToloCase = {
  author: "Kate Tolo",
  adaptation: "First-person adaptation by Mogging from Kate Tolo’s published account.",
  protocol: "https://katetolo.com/protocol/",
  article: "https://blueprint.bryanjohnson.com/blogs/news/kate-tolo-skin-protocol",
  essay: "https://katetolo.substack.com/p/im-30-and-my-skin-age-is-21-heres",
  study: "https://www.egms.de/static/en/journals/iprs/2023-12/iprs000177.shtml",
  photos: katePhotoBase + "kate-tolo-skin-transformation-age-23-vs-30.webp?v=1784740031",
  scan: katePhotoBase + "kate-tolo-visia-skin-age-analysis.webp?v=1784762945",
  disclaimer: "Kate Tolo’s results are self-reported and reflect several changes made together. VISIA estimates visible skin features. This course is educational and is not medical advice.",
  photoCredit: "Kate Tolo / Blueprint · April 2019 and June 2026",
  scanCredit: "Kate Tolo / Blueprint · June 2023 VISIA baseline",
} as const;

export const kateProtocolPhotos = {
  "tolo-acne": {
    file: "kate-tolo-acne-progression-comparison.webp?v=1784765668",
    caption: "Kate Tolo’s published close-ups of her cheek and jaw during acne flares.",
  },
  "tolo-uv": {
    file: "kate-tolo-bryan-johnson-sun-protection.webp?v=1784765681",
    caption: "Kate Tolo and Bryan Johnson demonstrate sun protection outdoors and in the car.",
  },
} as const;

export function kateProtocolPhotoFor(id: string) {
  const photo = kateProtocolPhotos[id as keyof typeof kateProtocolPhotos];
  if (!photo) return undefined;
  return { uri: katePhotoBase + photo.file, caption: photo.caption };
}

export const coursePortraitFrames = {
  lighting: {
    alt: ["Portrait lit from the side", "Portrait lit from the front", "Portrait lit from above"],
    focus: [[67, 57, 24, 23], [50, 53, 54, 24], [50, 41, 57, 17]],
  },
  protection: {
    alt: ["Woman in shade", "Woman wearing a sun hat and sunglasses", "Uncovered ears and neck"],
    focus: [[50, 47, 76, 78], [50, 34, 76, 23], [50, 72, 69, 26]],
  },
  hair: {
    alt: ["Natural center part", "Soft side part", "Hair swept back"],
    focus: [[50, 28, 61, 30], [39, 32, 48, 30], [53, 25, 62, 24]],
  },
} as const;

export type CoursePortrait = keyof typeof coursePortraitFrames;

export type CourseLesson = {
  id: string;
  title: string;
  minutes: number;
  intro: string;

  guide: {
    title: string;
    kind:
      | "light"
      | "position"
      | "focus"
      | "checklist"
      | "routine"
      | "timeline"
      | "trend"
      | "journal";
    afterSection: number;
    values?: [string, string, string];
    portrait?: CoursePortrait;
  };
  controls: [string, string, string];
  captions: [string, string, string];
  sections: { title: string; body: string }[];
  question: string;
  answers: [string, string];
  correct: 0 | 1;
  explanation: string;
  source?: { title: string; url: string };
  references?: { title: string; url: string }[];
  practice?: string;
  clip?: { file: string; title: string; description: string; silent?: true };

};
export const courseStudies = {
  "capture-light": { file: "lighting", title: "One face, three lights", times: [0.6, 2.9, 5.2] },
  "capture-position": { file: "camera-distance", title: "Same face, different camera setup", times: [0.6, 2.9, 5.2], credit: "Illustrative portrait and perspective simulation" },
  "capture-expression": { file: "resting-pose", title: "Three places to release a pose", times: [0.6, 2.9, 5.2], credit: "Generated portrait with feature guides" },
  "skin-foundation": { file: "routine", title: "Three jobs in a skin routine", times: [0.6, 2.9, 5.2] },
  "skin-protect": { file: "protection", title: "Shade, clothing and exposed skin", times: [0.6, 2.9, 5.2] },
  "skin-change": { file: "skin-check-in", title: "Keep the same area in view", times: [0.6, 2.9, 5.2], credit: "Generated portrait. No treatment outcome is simulated." },
  "style-frame": { file: "frame-fit", title: "Inspect frame fit in three places", times: [0.6, 2.9, 5.2], credit: "Generated portrait with fit guides" },
  "style-hair": { file: "hair", title: "How the part changes the frame", times: [0.6, 2.9, 5.2] },
  "tolo-scan": { file: "cheek-tone", title: "How cheek tone changes in matched lighting", times: [0.6, 2.9], credit: "Generated demonstration. Kate Tolo’s original photos appear separately." },
  "tolo-uv": { file: "sun-exposure", title: "See where exposure can reach", times: [0.6, 2.9, 5.2], credit: "Generated illustration. Visible light and shadows do not measure UV exposure." },
  "tolo-procedures": { file: "skin-markers", title: "Fine lines, UV spots and brown spots", times: [0.6, 2.9, 5.2], credit: "Generated portrait with illustrative overlays. UV spots require appropriate imaging." },
} as const;

export type CourseStudy = (typeof courseStudies)[keyof typeof courseStudies] & { credit?: string };

export function courseStudyFor(id: string): CourseStudy | undefined {
  return courseStudies[id as keyof typeof courseStudies];
}

export function courseStudyPhase(times: readonly number[], time: number, duration = 8) {
  const returnAt = times.length === 2 ? duration * .8 : (times[times.length - 1] + duration) / 2;
  if (time >= returnAt) return 0;
  return times.reduce((phase, mark, index) => index > 0 && time >= (mark + times[index - 1]) / 2 ? index : phase, 0);
}

export type Course = {
  id: string;
  title: string;
  subtitle: string;
  category: string;
  publishedAt: string;

  lessons: CourseLesson[];
};

export const courses: Course[] = [
  {
    "id": "kate-tolo",
    "category": "Skin care",
    "publishedAt": "2026-11-27T00:00:00Z",
    "title": "How to DeAge your Skin",
    "subtitle": "Follow Kate Tolo’s five-step skin protocol, from treating persistent acne to the VISIA results she reported at 27 and 30.",
    "lessons": [
      {
        "id": "tolo-scan",
        "title": "How I got a skin-age reading of 21",
        "minutes": 5,
        "intro": "I was 30 when VISIA estimated my skin age at 21. My earliest scan showed 26 when I was 27. Those two numbers are the starting point for understanding what changed.",
        "guide": {
          "title": "Compare my VISIA readings",
          "kind": "timeline",
          "values": [
            "26",
            "21",
            "9"
          ],
          "afterSection": 0
        },
        "controls": [
          "Age 27",
          "Age 30",
          "Nine-year gap"
        ],
        "captions": [
          "My earliest published scan was taken June 23, 2023. It estimated a skin age of 26.",
          "I later reported a reading of 21 at age 30, five points below my baseline.",
          "At follow-up, my reported reading was nine years below my chronological age."
        ],
        "sections": [
          {
            "title": "The starting line I can document",
            "body": "My April 2019 photo shows my skin at 23. My earliest available scan is from June 2023, at 27. I shared another photo from June 2026, at 30. The photos tell the visible story, and the scans give me a separate way to compare the readings. I have no VISIA value for the 2019 photo."
          },
          {
            "title": "What went into my number",
            "body": "The camera uses visible, polarized and UV light. It tracks eight features: general spots, wrinkles, texture, pores, UV spots, brown spots, red areas and porphyrins, which are compounds associated with bacteria. The age estimate summarizes what this imaging method sees. Collagen, elasticity and bone structure fall outside that measurement."
          },
          {
            "title": "The two comparisons I make",
            "body": "My scan reading went from 26 to 21. The nine-year gap comes from comparing that last reading with my chronological age of 30. Several parts of my routine changed in the same period, so my published result gives the combined picture without assigning a share of it to any one change."
          }
        ],
        "question": "How much did my reported VISIA estimate change between scans?",
        "answers": [
          "Five points, from 26 to 21",
          "Nine points, from 30 to 21"
        ],
        "correct": 0,
        "explanation": "The two scans gave readings of 26 and 21. The gap of nine years compares the follow-up reading with my age of 30.",
        "practice": "Use my baseline scan and the three readings above. Write down the change between scans and the age gap at follow-up. Then name one thing you care about that VISIA can track and one that needs another measurement.",
        "references": [
          {
            "title": "Kate Tolo · Skin protocol and published images",
            "url": kateToloCase.article
          },
          {
            "title": "Kate Tolo · Original Substack essay",
            "url": kateToloCase.essay
          },
          {
            "title": "Henseler · Reproducibility of VISIA measurements",
            "url": kateToloCase.study
          }
        ],
        "clip": {
          "file": "skin-age",
          "title": "26, 21 and the nine-year gap",
          "description": "A silent, captioned comparison of the two reported VISIA scores.",
          "silent": true
        }
      },
      {
        "id": "tolo-acne",
        "title": "Step 1 · Why I took my acne seriously",
        "minutes": 5,
        "intro": "I lived with acne for years. When I finally treated it as a medical condition, the change felt transformative. That experience is why acne comes before wrinkle scores in my protocol.",
        "guide": {
          "title": "Separate the problems I started with",
          "kind": "timeline",
          "afterSection": 0
        },
        "controls": [
          "Active breakouts",
          "Marks left behind",
          "Treatment review"
        ],
        "captions": [
          "My published close-ups show inflamed spots along my cheek and jaw.",
          "Marks can remain after an individual breakout settles. Record them separately.",
          "I reported low-dose isotretinoin under physician supervision. The appropriate treatment depends on the diagnosis."
        ],
        "sections": [
          {
            "title": "The problem I had put up with for years",
            "body": "I had struggled with acne for years and kept underestimating how much it mattered to me. The cheek and jaw close-ups I published alongside the protocol show the inflamed breakouts I’d been dealing with. Faced with recurring breakouts, the first thing I wanted to improve was the active acne."
          },
          {
            "title": "What I tried and how it felt",
            "body": "I took low-dose oral isotretinoin, which I referred to as Accutane, with my physician overseeing treatment. In my write-up I described the change as life-changing. I put this first because another person’s starting point could be acne, rosacea, eczema or something else entirely. The diagnosis determines which treatment conversation to have."
          },
          {
            "title": "Research note · Who isotretinoin is for",
            "body": "The American Academy of Dermatology guideline recommends oral isotretinoin for acne that is severe, causes scarring or significant distress, or persists despite standard therapy. A clinician can choose among treatment options and explain monitoring, side effects and pregnancy precautions."
          }
        ],
        "question": "What did I put first in my published process?",
        "answers": [
          "Improving my age estimate with a cosmetic treatment",
          "Getting care for the skin condition I’d been struggling with"
        ],
        "correct": 1,
        "explanation": "Persistent acne was the issue I addressed with my physician. I put treatment of active conditions first in my framework.",
        "practice": "Make a short note for a clinician. Record when the breakouts began, where they recur, whether they hurt or scar, and which treatments you’ve already tried. Log new inflamed spots separately from existing marks.",
        "references": [
          {
            "title": "Kate Tolo · Skin protocol and published images",
            "url": kateToloCase.article
          },
          {
            "title": "Kate Tolo · Original Substack essay",
            "url": kateToloCase.essay
          },
          {
            "title": "Reynolds et al. · American Academy of Dermatology acne guideline",
            "url": "https://pubmed.ncbi.nlm.nih.gov/38300170/"
          }
        ]
      },
      {
        "id": "tolo-uv",
        "title": "Step 2 · What I changed day to day",
        "minutes": 5,
        "intro": "A few years before I published my result, I was eating McDonald’s daily and doing very little specifically for my skin. Working with Bryan Johnson changed how I approached sleep, food, exercise and sun exposure.",
        "guide": {
          "title": "Audit the protection I use",
          "kind": "timeline",
          "afterSection": 0
        },
        "controls": [
          "Outside",
          "In the car",
          "Daily routine"
        ],
        "captions": [
          "My protocol photos show a wide-brimmed hat, face covering and UV umbrella.",
          "I shared photos of covering up in the car and listed window tint as an option.",
          "My baseline list includes gentle cleansing and moisturizing. Red light was also part of my personal routine."
        ],
        "sections": [
          {
            "title": "The UV protection you can see in my photos",
            "body": "I take sun protection into situations that are easy to overlook. I wrote about wearing sunscreen and using hats, face coverings and a UV umbrella outdoors. I also included a photo of wearing a hat, sunglasses and a face covering in the car. In my framework, protecting skin from future exposure is a basic step even when a scan already shows UV spots."
          },
          {
            "title": "What else changed at the same time",
            "body": "I improved my sleep, nutrition and exercise, and I included cleansing, moisturizing and red light in my own baseline. My longer list also includes things I tried or used alongside those changes, such as collagen peptides, hyaluronic acid and vitamin C. Some products in the list came from Blueprint, the business I’m part of. My result came from a period with many overlapping changes, so I can’t give those products individual credit."
          },
          {
            "title": "Research note · Why prioritize sun protection",
            "body": "In a randomized Australian trial, people assigned to daily sunscreen had 24% less measured progression of skin aging over about 4½ years than those allowed to use it at their discretion. The researchers graded skin impressions from the back of the hand. That study gives independent evidence for regular sunscreen use, with a different endpoint from my facial scan."
          }
        ],
        "question": "Which result gives independent evidence for everyday sunscreen?",
        "answers": [
          "The randomized daily-use trial",
          "My personal VISIA score after several changes"
        ],
        "correct": 0,
        "explanation": "The trial compared sunscreen-use patterns directly. My protocol included sun protection alongside many other changes.",
        "practice": "List where you actually get sun in a typical week. Pick one recurring exposure you currently miss and plan the protection you’ll have on hand there. Save your plan beside your baseline routine.",
        "references": [
          {
            "title": "Kate Tolo · Skin protocol and published images",
            "url": kateToloCase.article
          },
          {
            "title": "Kate Tolo · Original Substack essay",
            "url": kateToloCase.essay
          },
          {
            "title": "Hughes et al. · Randomized sunscreen and skin aging trial",
            "url": "https://pubmed.ncbi.nlm.nih.gov/23732711/"
          }
        ]
      },
      {
        "id": "tolo-retinoids",
        "title": "Step 3 · How I read a baseline scan",
        "minutes": 5,
        "intro": "I’d get a VISIA scan before picking the next treatment. Photograph the report while you’re there. The individual measurements are what I’d use to work out which question to take to a clinician.",
        "guide": {
          "title": "Read my example scorecard",
          "kind": "timeline",
          "values": ["28th", "19th", "12th"],
          "afterSection": 1
        },
        "controls": [
          "Brown spots",
          "Wrinkles",
          "UV spots"
        ],
        "captions": [
          "28th percentile in my worked example. Ask what is causing the brown spots.",
          "19th percentile in the example. The next question is what kind of lines the scan is detecting.",
          "12th percentile in the example. Review ongoing UV exposure and protection."
        ],
        "sections": [
          {
            "title": "Save the feature report",
            "body": "When I explain how to start, I suggest finding a clinic with VISIA and keeping a photo of the results. Write down the date and save both the overall estimate and the feature table. At follow-up you’ll want the exact labels used for texture, redness or spots, especially if the overall number moves in a different direction."
          },
          {
            "title": "Use my example without mistaking it for my scan",
            "body": "In the example I published, red areas came in at the 98th percentile, porphyrins at the 90th, pores at the 88th and texture at the 76th. Brown spots were at the 28th, wrinkles at the 19th and UV spots at the 12th. I made that example to show how a report can reveal several distinct questions even when some features score well. A percentile ranks a feature against the device’s comparison group. Take the other example from my essay. A red-area reading of 55 puts that feature at the 55th percentile for the device’s comparison group, close to the middle."
          },
          {
            "title": "How I get from a number to a question",
            "body": "I’d take the feature to a clinician and ask what could be causing it. Brown spots and red areas can each have several causes. The scan helps point out what to examine, while an examination can tell you whether the finding needs treatment, monitoring or a different kind of assessment."
          }
        ],
        "question": "In my worked example, what does the 12 beside UV spots represent?",
        "answers": [
          "A 12th-percentile result for UV spots",
          "Twelve percent of the face damaged by UV"
        ],
        "correct": 0,
        "explanation": "It’s a relative rank for that feature. The device displays it separately from the measurements for brown spots or wrinkles.",
        "practice": "Use the example tabs to choose one area to investigate. Write the exact feature, the percentile, what you notice in real life and the first question you’d ask at a visit. If you have a report, attach a photo.",
        "references": [
          {
            "title": "Kate Tolo · Skin protocol and published images",
            "url": kateToloCase.article
          },
          {
            "title": "Kate Tolo · Original Substack essay",
            "url": kateToloCase.essay
          },
          {
            "title": "Henseler · Reproducibility of VISIA measurements",
            "url": kateToloCase.study
          }
        ]
      },
      {
        "id": "tolo-procedures",
        "title": "Step 4 · How I choose what to target",
        "minutes": 5,
        "intro": "I’ve used prescriptions, topicals and in-clinic procedures. When I explain how to pick one, I start with the specific skin concern and work back to the evidence for treating it.",
        "guide": {
          "title": "Match my examples to a specific concern",
          "kind": "timeline",
          "afterSection": 0
        },
        "controls": [
          "Fine lines",
          "UV exposure",
          "Brown spots"
        ],
        "captions": [
          "I used tretinoin and gave wrinkles as an example target. Ask whether the evidence fits your concern.",
          "In my example, UV spots point back to the protection habits I use outdoors and in the car.",
          "I named hydroquinone as a treatment to discuss for brown spots. The diagnosis comes first."
        ],
        "sections": [
          {
            "title": "My examples and the topicals I actually used",
            "body": "I listed a BHA, niacinamide, azelaic acid and tretinoin among the things I’ve used. In my example scorecard, I matched a wrinkle concern to a discussion about tretinoin, UV damage to sun protection and brown spots to a discussion about hydroquinone. Hydroquinone appears as an example in the decision process. My published list of personal treatments includes tretinoin."
          },
          {
            "title": "What I tried in clinic",
            "body": "Across the period I’ve written about, I listed microneedling, IPL (BBL), Sculptra, a 1550-nm laser, Sofwave and a 595-nm pulsed dye laser. I reported reaching the scan result before trying Botox and filler for facial balancing. My write-up records what I used across the period. It gives no session-by-session feature scores, so I can’t put a percentage of my improvement on any device."
          },
          {
            "title": "Research note · Match the study to the diagnosis",
            "body": "A two-year controlled trial of topical tretinoin measured facial photodamage. A separate randomized split-face study compared pulsed dye laser and IPL in patients with diagnosed rosacea, tracking redness and visible vessels. Those designs tell you which outcomes were studied and who was studied. Ask a clinician how closely the participants and outcomes match your concern, plus what downtime and side effects to expect."
          }
        ],
        "question": "What can I conclude about the device that contributed most to my VISIA change?",
        "answers": [
          "The most recent device deserves the largest share",
          "My published readings cannot isolate a device’s contribution"
        ],
        "correct": 1,
        "explanation": "I reported a combined result and a list of interventions. Choosing a device requires evidence for the specific condition you’re treating.",
        "practice": "Build a one-line treatment brief using my process. Start with a concern and the diagnosis you want clarified. Ask what clinical evidence applies to your skin, which outcome to track and what tradeoff would make you choose a different option.",
        "references": [
          {
            "title": "Kate Tolo · Skin protocol and published images",
            "url": kateToloCase.article
          },
          {
            "title": "Kate Tolo · Original Substack essay",
            "url": kateToloCase.essay
          },
          {
            "title": "Kang et al. · Two-year controlled tretinoin study",
            "url": "https://pubmed.ncbi.nlm.nih.gov/16060712/"
          },
          {
            "title": "Neuhaus et al. · Randomized split-face trial of pulsed dye laser and IPL",
            "url": "https://pubmed.ncbi.nlm.nih.gov/19397667/"
          }
        ]
      },
      {
        "id": "tolo-retest",
        "title": "Step 5 · How I retest and decide what’s next",
        "minutes": 5,
        "intro": "I end the protocol by going back for another scan. My own comparison went from 26 to 21. For the next decision, I’d give just as much attention to the individual feature I set out to change.",
        "guide": {
          "title": "Build a follow-up you can use",
          "kind": "timeline",
          "afterSection": 0
        },
        "controls": [
          "Save the before",
          "Record the change",
          "Compare the feature"
        ],
        "captions": [
          "Save your dated report and the feature you’re following.",
          "Record what you changed and when, alongside other changes and side effects.",
          "Rescan under comparable conditions and bring the two feature reports to your review."
        ],
        "sections": [
          {
            "title": "Go back to the question you started with",
            "body": "My suggestion is to rescan after trying a treatment. Start by reopening the report you saved at baseline. If your concern was brown spots, compare that feature and photos of the same area. Ask the clinic to reproduce the setup as closely as possible and ask your clinician when to expect a meaningful change."
          },
          {
            "title": "What my own result can tell you",
            "body": "My reported result is a comparison between two VISIA age estimates over three years. During that time I changed daily habits and used several treatments. I can point to the size of the change in the estimate while leaving the contribution of each intervention open. A dated record of what changed gives you a better chance of working that out in your own follow-up."
          },
          {
            "title": "Use the result to make a decision",
            "body": "Compare the chosen feature, whether you can see or feel a difference, and the burden of keeping up the treatment. If you can’t interpret the result, first check the capture conditions and what happened between visits. Take those details to the review before spending money on another product or procedure. I shared this process because I wanted people to have a way to evaluate what skincare marketing promises and make their own decisions with evidence."
          }
        ],
        "question": "Your overall reading improves while your target feature is unchanged. What should guide the next review?",
        "answers": [
          "The overall number alone",
          "The target feature, comparable photos and how you tolerated the plan"
        ],
        "correct": 1,
        "explanation": "I use the retest to answer the question that led to treatment. The overall number and the target feature can move differently.",
        "practice": "Write a baseline date, one feature, what you plan to change with your clinician and when to review it. Add one side effect or burden you’ll track. At the review, choose whether to continue, adjust the plan or gather a cleaner comparison.",
        "references": [
          {
            "title": "Kate Tolo · Skin protocol and published images",
            "url": kateToloCase.article
          },
          {
            "title": "Kate Tolo · Original Substack essay",
            "url": kateToloCase.essay
          },
          {
            "title": "Henseler · Precision of standardized skin imaging",
            "url": "https://www.egms.de/static/en/journals/iprs/2022-11/iprs000169.shtml"
          },
          {
            "title": "Henseler · Reproducibility of VISIA measurements",
            "url": kateToloCase.study
          }
        ]
      }
    ]
  },
  {
    id: "capture",
    category: "Analysis",
    publishedAt: "2026-10-20T00:00:00Z",
    title: "The repeatable scan.",
    subtitle:
      "Light. Position. Baseline. Learn to make every check-in comparable.",
    lessons: [
      {
        id: "capture-light",
        clip: { file: "cheek-study", title: "Watch light and surface detail change the read", description: "A captioned MogLabs cheek study. Follow the shadows, color and outline around the point of the cheek." },
        practice: "Take two reference shots 30 seconds apart with the same expression. Turn just the light or turn your body and move the camera with it. Circle whichever cheek detail changes. Give that detail less weight in older photos with a mismatched setup.",
        references: [{"title": "Henseler · Precision of standardized skin imaging", "url": "https://www.egms.de/static/en/journals/iprs/2022-11/iprs000169.shtml"}],
        guide: {
          title: "See what light changes",
          kind: "light",
          portrait: "lighting",
          afterSection: 0,
        },
        title: "Find your light",
        minutes: 5,
        intro:
          "A different light can look like a different result. Start with conditions you can repeat.",
        controls: ["Side light", "Front light", "Overhead"],
        captions: [
          "Side light creates strong shadows on one side.",
          "Soft, even light makes details easier to compare.",
          "Overhead light can deepen shadows around the eyes.",
        ],
        sections: [
          {
            title: "Face the light",
            body: "Stand facing a window with indirect daylight. Keep the window roughly behind your camera rather than behind your head. If sunlight makes you squint or creates a hard stripe across your face, move farther into the room or use a sheer curtain. Turn off strong overhead lights so you are not mixing two very different light sources.\n\nCheck both cheeks and the area under your eyes before taking a photo. You are looking for readable detail on both sides, not a dramatic portrait. The interactive example below keeps the face fixed while changing the direction of the simulated light. Notice how the shadows alone change the impression.",
          },
          {
            title: "Make it repeatable",
            body: "Choose a position you can find again. A floorboard, a chair, or the edge of a desk makes a useful reference. Use the same room and a similar time of day, but check the light itself: a sunny afternoon and an overcast afternoon can look different even when the clock matches.\n\nKeep beauty filters, portrait effects, and flash off. Avoid changing exposure just to make the image look better. If the light is substantially different, record that with your check-in and compare cautiously. An image that looks sharper or more sculpted is not automatically evidence that your features changed.",
          },
          {
            title: "Try this before your next scan",
            body: "Take one test photo with the window to your side and another while facing it. Keep your distance, expression, and camera height the same. Compare the eye sockets, nose shadow, and cheek texture. Pick the setup that is easier to reproduce, then use it for future check-ins.\n\nYou do not need to save every test. The purpose is to understand your setup once, so later comparisons need fewer guesses.",
          },
        ],
        question: "Which setup is easiest to repeat fairly?",
        answers: [
          "Soft front light, same room",
          "A different dramatic light each time",
        ],
        correct: 0,
        explanation:
          "Consistency makes your own reports more useful. Lighting and camera processing can affect every estimate.",
      },
      {
        id: "capture-position",
        practice: "Use the same camera at about 30 cm and 1.5 m. Keep it level and use the same light. Crop the farther image to match the eye-to-eye width, then compare how wide the nose looks relative to the cheekbones. Note which distance you can reproduce for future check-ins.",
        references: [{"title": "Ward et al. · Short-distance photographic distortion", "url": "https://pmc.ncbi.nlm.nih.gov/articles/PMC5876805/"}],
        guide: {
          title: "Find a neutral angle",
          kind: "position",
          afterSection: 1,
        },
        title: "Keep your position",
        minutes: 5,
        intro:
          "Use the eye line as a guide, not a target to force your face into.",
        controls: ["Too close", "Eye level", "Tilted"],
        captions: [
          "Watch the nose relative to the cheeks as the simulated center expands. A closer camera makes nearer features project larger.",
          "Use the eye line and centerline to reset the comparison. Match eye-to-eye width when you crop.",
          "The diagonal guide follows the tilt. Compare with the level view before attributing asymmetry to your face.",
        ],
        sections: [
          {
            title: "Start at eye level",
            body: "Set the camera around eye height, look straight ahead, and use a stand or timer if holding the phone makes you tip your head. Record the distance from your face to the lens before you crop. A crop can make the face larger in the frame while preserving the perspective chosen at capture.\n\nWard and colleagues modeled facial projection at different distances. At 30 cm their model made the nose look roughly 30% wider relative to cheekbone width than in an orthographic view. At 1.5 m the modeled distortion was negligible by that comparison. Use the study as a reason to fix your setup. The loop reproduces the direction of the effect with an illustrative edit.",
          },
          {
            title: "Use the guide without posing",
            body: "The guide is a framing aid, not a shape you must force your face to match. Keep your neck comfortable and let your shoulders settle. If your face sits outside the frame, move the phone or your position rather than stretching your chin toward it.\n\nIn the example, compare the close, level, and tilted views. The image and its overlay move together. Pay attention to how the eye line and apparent jaw angle change when the camera rotates, without treating any of the views as a better version of the person.",
          },
          {
            title: "Save a position you can find again",
            body: "Write down which camera you used, where you stood, and how you supported the phone. Use a familiar object or a stand as a distance reference. Recreate those details for your next scan before changing anything in your routine.\n\nIf you have to switch phones or lenses, treat the first image from the new setup as a fresh reference. Keeping that context is more useful than trying to adjust the new image until it matches the old score.",
          },
        ],
        question: "What should stay the same between scans?",
        answers: [
          "Only your hairstyle",
          "Camera height, distance, and expression",
        ],
        correct: 1,
        explanation:
          "A stable capture setup helps distinguish image variation from a consistent trend.",
      },
      {
        id: "capture-expression",
        practice: "Take three neutral shots with a breath between them, then one with a tight jaw. Compare lip width and lower-face outline before picking your neutral reference. Note which feature moves when you tense.",
        references: [{"title": "Henseler · Precision of standardized skin imaging", "url": "https://www.egms.de/static/en/journals/iprs/2022-11/iprs000169.shtml"}],
        guide: {
          title: "Relax, one area at a time",
          kind: "focus",
          afterSection: 1,
        },
        title: "Keep your expression neutral",
        minutes: 5,
        intro:
          "The same relaxed expression makes your check-ins easier to compare.",
        controls: ["Jaw", "Eyes", "Shoulders"],
        captions: [
          "Let your lips rest naturally. Avoid clenching.",
          "Look straight ahead without squinting.",
          "Lower your shoulders and breathe normally.",
        ],
        sections: [
          {
            title: "Release the pose",
            body: "Pause before pressing the shutter. Let your jaw rest comfortably, bring your lips together without pressing, and breathe normally. You should not need to hold a strained position while the timer runs.\n\nWatch for small habits that change a photo: lifting one brow, narrowing the eyes, clenching the jaw, or pushing the head forward. These can alter the visible outlines and shadows. A relaxed, repeatable expression makes your own history easier to interpret.",
          },
          {
            title: "Check one area at a time",
            body: "Use the guide to look separately at your jaw, eyes, and overall frame. The overlay shows which part of the same photograph you are reviewing. It is not an instruction to tighten that area or force symmetry.\n\nFirst relax your mouth and jaw. Then look ahead without widening or narrowing your eyes. Finally lower your shoulders and check that you have not leaned toward the camera. This short sequence is easier to repeat than trying to remember a particular pose.",
          },
          {
            title: "Choose comfort over a score",
            body: "Take a test image, lower the phone, and reset your posture. If you can comfortably return to the same expression, the setup is usable. If it requires effort or breath-holding, simplify it.\n\nKeep the neutral expression for your comparison photos. You can still take expressive photos elsewhere; the purpose of this particular image is consistency, not judging how you should look in everyday life.",
          },
        ],
        question: "What expression gives you a useful baseline?",
        answers: [
          "A comfortable, relaxed expression",
          "A clenched jaw and narrowed eyes",
        ],
        correct: 0,
        explanation:
          "A repeatable neutral expression gives your next scan a more useful comparison.",
      },
      {
        id: "capture-baseline",
        practice: "Record camera, distance, height, light direction and processing settings alongside your reference. Try recreating the setup from the note alone the next day and repair any ambiguous instruction.",
        references: [{"title": "Henseler · Precision of standardized skin imaging", "url": "https://www.egms.de/static/en/journals/iprs/2022-11/iprs000169.shtml"}, {"title": "Ward et al. · Short-distance photographic distortion", "url": "https://pmc.ncbi.nlm.nih.gov/articles/PMC5876805/"}],
        guide: {
          title: "Your capture checklist",
          kind: "checklist",
          afterSection: 1,
        },
        title: "Save your baseline",
        minutes: 5,
        intro:
          "Bring light, position and expression together into one setup you can repeat.",
        controls: ["Light", "Position", "Save"],
        captions: [
          "Choose soft light in front of you.",
          "Check eye level, distance and a relaxed face.",
          "Save one clear image as your starting point.",
        ],
        sections: [
          {
            title: "Build a short capture checklist",
            body: "Use one camera and lens, clean the lens, face a soft light source, and keep your head upright. Make sure filters and portrait effects are off. Check that hair, a hand, or a phone case is not covering the part of your face you want to follow.\n\nDo these checks before looking at a score. Otherwise it is easy to keep retaking a photo until the number feels right, which gives you a less useful reference. A baseline should document a repeatable starting setup.",
          },
          {
            title: "Keep one clear starting record",
            body: "Save a clear image with a comfortable expression. Add a short note about the room, camera, and anything unusual, such as different lighting or a recent haircut. You are recording context, not writing a diary.\n\nUse the interactive guide to move through light, position, and saving. For later check-ins, compare against this first record and the most recent comparable one. Keep the original so your reference does not move every time you take a new picture.",
          },
          {
            title: "Know when to start a new baseline",
            body: "A major camera change, a different lens, or an unavoidable new lighting setup may justify a separate reference. Label the change rather than mixing the two setups as though they were identical.\n\nAn older image can remain part of your history without being a fair numerical comparison. The value of the record comes from knowing what stayed the same and what changed around the image.",
          },
        ],
        question: "Which baseline is most useful later?",
        answers: [
          "The photo with the most dramatic shadows",
          "A clear photo with a setup you can recreate",
        ],
        correct: 1,
        explanation:
          "Your baseline becomes useful when later photos use comparable conditions.",
      },
      {
        id: "capture-trends",
        practice: "Do three same-session captures before deciding what change to trust. If the movement between weeks is smaller than those repeat readings, treat the direction as uncertain and collect another comparable check-in.",
        references: [{"title": "Henseler · Precision of standardized skin imaging", "url": "https://www.egms.de/static/en/journals/iprs/2022-11/iprs000169.shtml"}],
        guide: {
          title: "One point becomes a pattern",
          kind: "trend",
          afterSection: 1,
        },
        title: "Read a trend, not a verdict",
        minutes: 5,
        intro: "One image is a starting point. Your history gives it context.",
        controls: ["Baseline", "Check-in", "Trend"],
        captions: [
          "Save your first well-lit scan as a baseline.",
          "Repeat the setup when you choose to check in.",
          "Look across several observations instead of one jump.",
        ],
        sections: [
          {
            title: "Compare like with like",
            body: "Before comparing numbers, compare the photographs. Check light direction, camera height, distance, expression, and whether the same areas are visible. If one photo has strong shadows and the other has even front light, start by explaining that difference.\n\nLook at individual areas as well as the overall estimate. A change in one category does not mean every area changed. The sample chart builds from a baseline to several check-ins. Notice why one extra point gives less context than a series of comparable observations.",
          },
          {
            title: "Read several check-ins together",
            body: "One higher or lower estimate can reflect the image rather than a lasting change. Keep a regular check-in schedule you can maintain and look for patterns across comparable records. Repeated scans taken minutes apart mostly give you more versions of the same moment.\n\nKeep notes factual: a new product, a haircut, a different camera, or an interrupted routine. When a pattern appears, ask which of those changed at the same time. A chart can show that two things happened together; it cannot identify the cause on its own.",
          },
          {
            title: "Turn the review into a next step",
            body: "Choose one practical adjustment after reviewing your history. It may be improving the capture setup, keeping a comfortable routine, or asking a professional about an ongoing concern. Avoid changing several things because of one number.\n\nSave the next check-in under similar conditions. That gives your future review a clearer question to answer: did the observation repeat, and was the comparison fair?",
          },
        ],
        question: "Does one higher score prove your routine worked?",
        answers: [
          "No; review conditions and several scans",
          "Yes; every change is physical progress",
        ],
        correct: 0,
        explanation:
          "A trend is observational. It does not prove that a routine caused a change.",
      },
    ],
  },
  {
    id: "skin",
    category: "Skin care",
    publishedAt: "2026-10-20T00:00:00Z",
    title: "The everyday skin routine.",
    subtitle:
      "Build your foundation, protect it, and learn what your skin tolerates.",
    lessons: [
      {
        id: "skin-foundation",
        practice: "Choose a primary outcome and a burden measure. For acne, count newly inflamed lesions weekly and record irritation. A single age or texture score can hide improvement in one area and a setback elsewhere.",
        references: [{"title": "Reynolds et al. · Acne clinical guideline", "url": "https://pubmed.ncbi.nlm.nih.gov/38300170/"}],
        guide: {
          title: "Give each step a job",
          kind: "routine",
          afterSection: 0,
        },
        title: "Start with a foundation",
        minutes: 5,
        intro:
          "A short routine you can follow is more useful than a shelf full of products.",
        controls: ["Cleanse", "Moisturize", "Protect"],
        captions: [
          "Cleanse gently; avoid scrubbing your skin.",
          "Choose a moisturizer your skin tolerates.",
          "Use broad-spectrum SPF 30 or higher as directed.",
        ],
        sections: [
          {
            title: "Give each basic a job",
            body: "Think of a routine as a few separate jobs: cleaning what needs to come off, keeping dry skin comfortable, and protecting exposed skin outdoors. A longer shelf of products does not automatically make those jobs easier. Choose products you can use consistently and tolerate.\n\nStart by listing what you already use and when. If two products do the same job, you may not need both. Keep prescribed care on the plan you were given instead of replacing it with an app suggestion.",
          },
          {
            title: "Build around comfort",
            body: "A gentle cleanser, a suitable moisturizer, and sun protection can form a simple starting routine. Dryness, stinging, and recurring irritation are useful things to notice; a photo score is not a substitute for them.\n\nUse the three-step guide to review the job of each basic: cleanse, moisturize, and protect. Select a step to see its purpose before deciding whether your routine already covers it. Follow the product label and keep products away from areas the label excludes.",
          },
          {
            title: "Make the routine easy to repeat",
            body: "Put the products you actually use together and connect the routine to an existing moment, such as washing before bed. Keep a brief record of the product names so you can remember what changed later.\n\nIf your current routine is comfortable, you do not need to replace it simply to follow a course. Use the lesson to identify a missing step or an unnecessary duplicate, then make one manageable adjustment.",
          },
        ],
        question: "What makes a good starting routine?",
        answers: [
          "As many active products as possible",
          "A few gentle basics used consistently",
        ],
        correct: 1,
        explanation:
          "A simple foundation makes it easier to notice what your skin tolerates.",
        source: {
          title: "AAD: skin care basics",
          url: "https://www.aad.org/public/everyday-care/skin-care-basics/care/skin-care-budget",
        },
      },
      {
        id: "skin-cleanse",
        practice: "Log tightness five minutes after washing and visible residue at the same time. Change just the amount of cleanser or washing technique for several days. Keeping the rest stable helps isolate which step affects comfort.",
        guide: { title: "A gentler wash", kind: "routine", afterSection: 1 },
        title: "Cleanse without overdoing it",
        minutes: 5,
        intro: "Start the routine with a gentle wash, then keep moisture in.",
        controls: ["Wet", "Cleanse", "Moisturize"],
        captions: [
          "Use lukewarm water rather than very hot water.",
          "Use your fingertips and follow the cleanser label.",
          "Pat dry gently and apply a moisturizer you tolerate.",
        ],
        sections: [
          {
            title: "Clean without scrubbing",
            body: "Wet your face with lukewarm water and use your fingertips to spread a gentle cleanser. Avoid treating a washcloth, brush, or rough scrub as a requirement for a thorough wash. Rinse carefully and pat dry with a soft towel.\n\nThe American Academy of Dermatology advises limiting washing to twice daily and after heavy sweating. More frequent washing is not a shortcut to clearer skin. If your clinician has given different instructions for a condition or treatment, follow those.",
          },
          {
            title: "Notice the result after washing",
            body: "Check how your face feels after the water has dried. Tightness or stinging is a reason to review the product or technique, not a sign that you cleaned especially well. Apply a suitable moisturizer when your skin needs it.\n\nIn the guide, move through wetting, cleansing, and moisturizing. The sequence keeps technique in focus: wet first, cleanse gently, then moisturize as needed. It does not measure changes in pores, oil, or the skin barrier.",
          },
          {
            title: "Change technique before adding more",
            body: "If a wash is uncomfortable, first check water temperature, pressure, frequency, and how much product you use. Keep the rest of your routine stable while making a small adjustment. This makes it easier to understand your own response.\n\nPersistent irritation, a rash, or worsening symptoms deserve professional advice. Do not keep washing or exfoliating harder in an attempt to correct what you see in a photograph.",
          },
        ],
        question: "How should your skin feel after a basic routine?",
        answers: [
          "Scrubbed until it feels tight",
          "Comfortable, without persistent stinging",
        ],
        correct: 1,
        explanation:
          "Gentle cleansing and moisturizing support a routine you can tolerate and repeat.",
        source: {
          title: "AAD: face washing",
          url: "https://www.aad.org/public/everyday-care/skin-care-basics/care/face-washing-101",
        },
      },
      {
        id: "skin-protect",
        practice: "Use your actual routine as an exposure map. Identify one repeatedly uncovered zone and one time you end up outside longer than expected. Choose a repeatable fix for each before comparing SPF labels again.",
        references: [{"title": "Hughes et al. · Randomized sunscreen trial", "url": "https://pubmed.ncbi.nlm.nih.gov/23732711/"}],
        guide: {
          title: "Protection, in layers",
          kind: "focus",
          portrait: "protection",
          afterSection: 1,
        },
        title: "Make protection a daily step",
        minutes: 5,
        intro: "Complete your daytime basics with a sun-protection plan.",
        controls: ["Shade", "Clothing", "Sunscreen"],
        captions: [
          "Use shade when possible, especially in strong sun.",
          "Use protective clothing, a hat and sunglasses.",
          "Choose broad-spectrum SPF 30 or higher; follow the label.",
        ],
        sections: [
          {
            title: "Plan for the setting",
            body: "Think about where you will spend time outdoors, how long you will be there, and what shade is available. Clothing, a hat, and shade reduce the amount of exposed skin you need to manage. Sunscreen is one part of that plan.\n\nThe American Academy of Dermatology recommends broad-spectrum, water-resistant sunscreen with SPF 30 or higher. Choose a texture you are willing to use and follow the label. An appealing label or a high price does not replace those protection details.",
          },
          {
            title: "Apply with a deliberate check",
            body: "Read the directions for amount and application timing. Check exposed areas that are easy to miss, such as the ears, neck, and the edges of the face. Keep sunscreen away from the eyes as directed.\n\nOutdoors, reapply about every two hours and after swimming or sweating, following the product label. Use the guide to move between shade, clothing, and exposed facial areas. It illustrates the plan; it cannot measure your actual UV exposure or sunscreen coverage.",
          },
          {
            title: "Keep a usable reminder",
            body: "Place your outdoor items where you prepare to leave: sunscreen, hat, and any other protection you use. For a long outing, take what you need for reapplication rather than relying on the morning application.\n\nIf a sunscreen bothers your skin or eyes, look for a tolerable alternative and ask a dermatologist when necessary. Do not intentionally tan or burn to change a scan result.",
          },
        ],
        question: "What belongs in a sun-protection plan?",
        answers: [
          "Shade, protective clothing and sunscreen as directed",
          "Only sunscreen when a scan score drops",
        ],
        correct: 0,
        explanation:
          "Protection is a routine decision, independent of a cosmetic photo estimate.",
        source: {
          title: "AAD: choosing sunscreen",
          url: "https://www.aad.org/public/everyday-care/sun-protection/shade-clothing-sunscreen/choosing-right-sunscreen",
        },
      },
      {
        id: "skin-change",
        practice: "When evaluating an active, record meaningful dates, frequency, the first sign of benefit and the first sign of irritation. For photoaging evidence, see how the tretinoin trial compared a prescription cream with its vehicle over two years.",
        references: [{"title": "Kang et al. · Two-year, vehicle-controlled tretinoin trial", "url": "https://pubmed.ncbi.nlm.nih.gov/16060712/"}],
        guide: {
          title: "One change at a time",
          kind: "timeline",
          afterSection: 1,
        },
        title: "Introduce one change",
        minutes: 5,
        intro: "Make it easier to understand what agrees with your skin.",
        controls: ["Baseline", "One change", "Observe"],
        captions: [
          "Choose one area you can find again. Save a photo and note comfort before the change.",
          "Write down the product and the start date. Test new products as directed. The portrait stays the same.",
          "Return to the same area and lighting. Record irritation and visible change separately.",
        ],
        sections: [
          {
            title: "Give one change a clear purpose",
            body: "Before adding a product, write down what you want it to do and which product already serves that role. Follow the new product’s label instead of assuming that more frequent use will work faster. Keep a prescribed routine separate from experiments.\n\nAdding several products at once makes the result harder to interpret. If your skin becomes uncomfortable, you will have fewer clues about which change mattered. A small, documented change is easier to review and reverse.",
          },
          {
            title: "Test tolerance before routine use",
            body: "The American Academy of Dermatology outlines a small-area test for a new skincare product. It recommends an area such as the inner arm, with repeated applications over seven to ten days. Follow the product’s directions for how long it stays on, especially for rinse-off products. Keep prescription changes under your clinician’s instructions.\n\nIf itching, redness or swelling starts during testing, stop using the product. Persistent or serious symptoms warrant medical advice. The loop follows the same facial region for later observation, once you know whether the new product agrees with you.",
          },
          {
            title: "Compare a spot you can find again",
            body: "Choose a small region you can locate by a fixed landmark, such as the upper cheek beside the outer corner of your eye. Save an uncropped baseline with the reference region in view, then use the same room and camera at follow-up. Use the loop to see how the close-up relates back to the full portrait.\n\nWrite down changes you can see and changes you can feel in two separate fields. If your routine became uncomfortable before the region looked different, that timing matters. Bring both observations to a clinician if the concern persists.",
          },
        ],
        question: "Why change one product at a time?",
        answers: [
          "To understand tolerance more clearly",
          "To guarantee a higher scan score",
        ],
        correct: 0,
        explanation:
          "Comfort and tolerance are useful feedback. No product can guarantee a particular scan result.",
        source: {
          title: "AAD: testing skin-care products",
          url: "https://www.aad.org/public/everyday-care/skin-care-secrets/prevent-skin-problems/test-skin-care-products/",
        },
      },
      {
        id: "skin-track",
        practice: "Retake the same target area under fixed lighting. Enter your observation before pulling up the older photo. This makes the target and conditions do more of the work than your memory of the last result.",
        references: [{"title": "Henseler · Reproducibility of VISIA measurements", "url": "https://www.egms.de/static/en/journals/iprs/2023-12/iprs000177.shtml"}],
        guide: {
          title: "A check-in with context",
          kind: "journal",
          afterSection: 0,
        },
        title: "Make a useful check-in",
        minutes: 5,
        intro: "Pair a consistent photo with what you actually notice.",
        controls: ["Photo", "Routine", "Review"],
        captions: [
          "Use the same soft light for your photo.",
          "Keep a record of the routine you followed.",
          "Review comfort and visible changes together.",
        ],
        sections: [
          {
            title: "Track observations you can describe",
            body: "Choose a small set of things you can notice consistently: comfort after cleansing, recurring dryness, a visible area you are following, or whether you completed your routine. Use plain descriptions rather than trying to diagnose a condition from an image.\n\nA brief note can be enough. Record what you used and any change in the setup around the photo. Do not add measurements that the image or your records cannot actually support.",
          },
          {
            title: "Separate routine activity from outcomes",
            body: "A completed task tells you that you recorded the action. A later photo tells you what was visible under that capture setup. Neither record proves that a particular product caused the change.\n\nThe example keeps a capture note, a routine record, and a comfort observation separate so you can review each without confusing an action with an outcome. Your own Progress page uses saved observations. Compare the dates and the capture conditions before connecting those observations to a routine change.",
          },
          {
            title: "Bring useful records to a professional",
            body: "If a concern persists, organize a short timeline of symptoms, products, and clear photos. This gives a dermatologist more context than a score alone. Mention discomfort and changes you cannot easily see in a picture.\n\nKeep routine records at a frequency that helps you make decisions. Tracking should make your care easier to understand, rather than turning every small day-to-day variation into another change to your routine.",
          },
        ],
        question: "What can a photo-based skin estimate do?",
        answers: [
          "Diagnose a skin condition",
          "Help compare visible cues in similar photos",
        ],
        correct: 1,
        explanation:
          "Photos can help you keep a visual record. Medical concerns need a qualified clinician.",
        source: {
          title: "AAD: finding a dermatologist",
          url: "https://www.aad.org/public/fad",
        },
      },
    ],
  },
  {
    id: "style",
    category: "Grooming",
    publishedAt: "2026-10-20T00:00:00Z",
    title: "Grooming, considered.",
    subtitle:
      "Understand your frame. Choose your details. Make the routine yours.",
    lessons: [
      {
        id: "style-frame",
        practice: "Try two frame widths from the same camera distance and in the same light. Check whether the glasses slide, catch on the cheeks when smiling, or sit unevenly from the front. Save the dimensions of the pair that stays put.",
        references: [{"title": "Canadian Association of Optometrists · Pupillary distance and lens fitting", "url": "https://opto.ca/eye-health-library/interpupillary-distance-pd"}],
        guide: { title: "Inspect the fit", kind: "focus", afterSection: 0 },
        title: "Find eyeglass frames that fit",
        minutes: 5,
        intro:
          "A frame can look right head-on and still slide, squeeze or touch your cheeks. Use three points on the same face to see where each fit problem starts.",
        controls: ["Bridge", "Hinges", "Brow line"],
        captions: [
          "Check where the bridge actually makes contact. Look down and speak normally to see if the frame slips.",
          "Follow the two hinges out toward the temples. Ask an optician to check pressure and adjustment here.",
          "Compare the upper rim with the brow line. Smile normally and check whether the lower rim moves against your cheeks.",
        ],
        sections: [
          {
            title: "Check contact before silhouette",
            body: "Put on the glasses and wait long enough to see where they settle. Look down, turn your head, and smile as you normally would. Pay attention to whether the frame slips, presses at the temples or lifts on your cheeks. The loop moves from bridge to hinges to brow so you can locate each part before trying it on yourself.",
          },
          {
            title: "Compare two pairs at the same distance",
            body: "Take a level photo from the same spot with each pair. Compare where the rims sit relative to your brows and how much of your eyes you can see. Then take a three-quarter photo to see where the temples meet the sides of your head. A close selfie can change the apparent relation between bridge and hinges, so keep the capture consistent.",
          },
          {
            title: "Save the dimensions of a pair you wear",
            body: "Many frames have lens width, bridge width and temple length printed inside the arm. Write down the numbers from a pair that stays comfortable through your day, and use them to narrow your next try-on. The measurements for placing prescription lenses come from where your eyes sit in the adjusted frame. An optician can check the optical centers and, for multifocals, the fitting height once the frame is sitting correctly.",
          },
        ],
        question: "What is a useful check after comparing the frames head-on?",
        answers: [
          "Look down and smile to check for slipping or cheek contact",
          "Choose entirely from how wide the frame looks in a selfie",
        ],
        correct: 0,
        explanation:
          "Checking the fit in motion catches movement and contact a still photo can miss.",
      },
      {
        id: "style-hair",
        practice: "Photograph one side of your normal part and one alternate direction. Repeat after hair has dried and after moving around for ten minutes. Choose the option based on shape you can reproduce and how it behaves over time.",
        guide: {
          title: "See how the part changes the frame",
          kind: "journal",
          portrait: "hair",
          afterSection: 1,
        },
        title: "Choose a haircut you can maintain",
        minutes: 5,
        intro:
          "Translate the frame you noticed into a practical conversation with your barber.",
        controls: ["Center part", "Side part", "Swept back"],
        captions: [
          "The center part brings hair down around both sides of the forehead. Check where your hair already falls.",
          "A softer side part exposes one brow and shifts the visible weight of the hair.",
          "Sweeping the hair back clears the forehead. Test whether the shape holds after your hair dries.",
        ],
        sections: [
          {
            title: "Work with texture and growth",
            body: "Notice where your hair naturally parts, which areas lift, and which areas lie flat. These details affect how much work a style takes. A picture of straight hair may not explain how the same silhouette behaves with curls or coils.\n\nSave references with a similar texture and separate the cut from the styling. Ask which parts need drying, a particular brush, or product. Knowing that before a cut prevents a polished reference from becoming an impractical daily routine.",
          },
          {
            title: "Describe the everyday version",
            body: "Decide how long you want to spend getting ready and whether you prefer a style that air-dries. Explain the environments it needs to work in, such as a helmet, exercise, or a workplace dress code.\n\nUse the three parting examples to choose what you want to show your barber. Bring your natural texture, a reference with the shape you want, and an honest estimate of how much styling time you can manage.",
          },
          {
            title: "Leave with clear maintenance steps",
            body: "Ask your barber or stylist to demonstrate the order of the steps, the tool, and an approximate amount of styling product. Take a short note while the process is fresh. Start with less product and follow its instructions.\n\nCheck whether the style stays comfortable through the day. If you are repeatedly fixing it or pulling at the hair, ask for a simpler adjustment rather than adding more steps indefinitely.",
          },
        ],
        question: "Which question helps you choose a realistic haircut?",
        answers: [
          "How do I recreate this with my hair and time?",
          "Which haircut guarantees a higher face score?",
        ],
        correct: 0,
        explanation:
          "A good reference starts a conversation about your hair and everyday upkeep.",
      },
      {
        id: "style-brows",
        practice: "Try a washable pencil at the tail on one side and leave the other side as it is. Check both at conversational distance with your forehead relaxed. Wash it off and swap sides before committing to trimming or shaping.",
        clip: {"file": "eyeliner-wing", "title": "See how a small eye-area change reads", "description": "A Creator Studio Qoves example. Follow the eyeliner line and keep the rest of the face as your visual reference."},
        guide: {
          title: "Keep the natural outline",
          kind: "focus",
          afterSection: 0,
        },
        title: "Keep the natural brow",
        minutes: 5,
        intro:
          "A few restrained details can keep brows tidy without chasing a new shape.",
        controls: ["Observe", "Brush", "Keep"],
        captions: [
          "Notice the natural start, arch and tail.",
          "Brush gently in the direction the hair grows.",
          "Keep the shape you have; avoid aggressive plucking.",
        ],
        sections: [
          {
            title: "Look before removing anything",
            body: "Brush your brows into a comfortable position and observe the direction of the hairs. Small differences between the two sides are normal. A face overlay can help you see the region, but it is not a stencil for making the brows identical.\n\nWork in ordinary light and take breaks from close inspection. A magnified view can make a small detail seem more important than it appears in normal conversation.",
          },
          {
            title: "Keep changes conservative",
            body: "Begin with brushing rather than removing hair. If you want a shape change, describe the result to a qualified professional and ask what can be done without over-thinning. Avoid improvising a sharp outline from an overlay.\n\nThe guide keeps the photograph fixed while highlighting the brow and eye region. It shows where to look, not where you should cut or pluck. Do not bring sharp tools close to the eye to copy a diagram.",
          },
          {
            title: "Review at normal distance",
            body: "Step back after any grooming and look at the full face, rather than alternating between individual hairs. If you take comparison photos, use the same light and distance.\n\nGive yourself time before making another removal decision. A light-touch approach is easier to adjust later than repeatedly changing the outline in one session.",
          },
        ],
        question: "What is a sensible first step?",
        answers: [
          "Remove a lot of hair to make both brows identical",
          "Observe the natural shape and brush gently",
        ],
        correct: 1,
        explanation:
          "A conservative approach makes it easier to preserve your natural frame.",
      },
      {
        id: "style-groom",
        practice: "Change one boundary at a time. For facial hair, take before and after photos at eye level and three-quarter view with the same camera distance. Check whether a choice that works from the front also follows the jaw in profile.",
        references: [
          { title: "Ward et al. · Short-distance photographic distortion", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC5876805/" },
          { title: "Daniel et al. · Randomized shaving-regimen study", url: "https://pubmed.ncbi.nlm.nih.gov/23652888/" },
        ],
        guide: {
          title: "Three finishing touches",
          kind: "focus",
          afterSection: 1,
        },
        title: "Keep grooming intentional",
        minutes: 5,
        intro:
          "Small, comfortable details can make a routine easier to maintain.",
        controls: ["Hair", "Brows", "Beard"],
        captions: [
          "Choose an easy-to-repeat hair routine.",
          "Keep your natural brow shape; avoid over-plucking.",
          "If you shave, use gentle technique and clean tools.",
        ],
        sections: [
          {
            title: "Choose a manageable outline",
            body: "Think about which grooming tasks you actually want to maintain: keeping hair clear of the eyes, brushing brows, or maintaining a comfortable facial-hair length. Choose a small number rather than treating every area as a project.\n\nUse a mirror and ordinary lighting to identify your preference. The guide highlights hair, brows, and the lower face separately. Its lines describe regions of the photograph; they are not instructions to change your bone structure or skin.",
          },
          {
            title: "Ask to see the technique",
            body: "A barber can show how to maintain a chosen length, follow the natural growth, and use the correct guard for your tool. Ask where to stop and which areas should be left alone. Keep the tool’s own cleaning and use instructions.\n\nIf shaving or grooming repeatedly leaves your skin uncomfortable, review the technique and seek suitable advice. Do not keep going over the same area just to match a very sharp reference image.",
          },
          {
            title: "Build a small maintenance kit",
            body: "Keep only the tools you understand how to use and the products you tolerate. Put them together, clean them as directed, and replace worn parts according to the manufacturer’s guidance.\n\nTake a normal-distance photo of a result you like and make a short note of the tool or guard used. That gives your next grooming session a practical reference without requiring you to recreate a dramatic studio image.",
          },
          {
            title: "Separate closeness from comfort",
            body: "If shaving triggers repeated bumps, track how many new bumps appear along your usual shave line and how long they last. A randomized study of 90 men with pseudofolliculitis barbae compared three shaving regimens. It found different patterns for ingrown hairs and other symptoms, so pick an outcome before deciding whether a closer shave is worth it. Bring the pattern and your routine to a dermatologist if the area stays inflamed or scars.",
          },
        ],
        question: "Should a grooming step hurt?",
        answers: [
          "Yes, if it promises fast results",
          "No; stop a step that causes pain",
        ],
        correct: 1,
        explanation:
          "Pain is a reason to stop and reassess, not a measure of progress.",
      },
      {
        id: "style-routine",
        practice: "Time the routine on an ordinary day. Keep the two changes you can verify in a matched photo or repeatable comfort check. Defer steps that add time without an observable effect.",
        guide: {
          title: "Make room for one habit",
          kind: "timeline",
          afterSection: 1,
        },
        title: "Make it your routine",
        minutes: 5,
        intro: "Choose one small action you can carry into the coming week.",
        controls: ["Choose", "Repeat", "Reflect"],
        captions: [
          "Choose one manageable grooming habit.",
          "Repeat it at a time that fits your day.",
          "Keep it if it feels useful; adjust if it does not.",
        ],
        sections: [
          {
            title: "Name one action and one moment",
            body: "Replace a broad intention such as “improve my grooming” with an action you can finish: brush your brows after getting dressed, prepare tomorrow’s products after washing, or book a haircut when your preferred shape becomes difficult to maintain.\n\nPick a moment that already happens in your day. Keep the action short enough that you can do it on an ordinary busy day, not just when you have extra time.",
          },
          {
            title: "Use completion as a record",
            body: "Mark a task after doing it. If you skip it, leave the record as it is instead of filling in a perfect streak. Honest records help you understand which parts of a routine fit your life.\n\nThe guide moves through choosing, repeating, and reviewing an action. Select a stage to review the decision you need to make. Repeating an action records consistency; it does not guarantee a physical result.",
          },
          {
            title: "Review and simplify",
            body: "After you have tried the action in your normal schedule, ask whether it was comfortable, useful, and easy to repeat. If it was too involved, shorten it or choose a better moment. A routine can improve by having fewer steps.\n\nKeep the part that works and change one obstacle at a time. Your completion history and later observations provide context for that review, while your own preferences decide what is worth continuing.",
          },
        ],
        question: "What makes a habit easier to maintain?",
        answers: [
          "A small action tied to a regular moment",
          "Changing every part of your routine at once",
        ],
        correct: 0,
        explanation:
          "A specific, manageable action is easier to repeat and adjust.",
      },
    ],
  },
];

export function courseProgress(course: Course, completed: string[]) {
  const count = course.lessons.filter((lesson) =>
    completed.includes(lesson.id),
  ).length;
  return {
    count,
    total: course.lessons.length,
    fraction: count / course.lessons.length,
    next: course.lessons.findIndex((lesson) => !completed.includes(lesson.id)),
  };
}

export function coursePublicationAge(publishedAt: string, now = Date.now()): string {
  const days = Math.max(0, Math.floor((now - Date.parse(publishedAt)) / 86_400_000));
  if (days === 0) return "Today";
  if (days < 7) return `${days}d ago`;
  if (days < 30) return `${Math.floor(days / 7)}w ago`;
  return `${Math.floor(days / 30)}m ago`;
}
