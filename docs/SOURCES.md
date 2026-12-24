# Sources

What this project reuses, and the research behind the plan. Last checked 24 December 2026.

## Code to reuse

New project, new code, with these pieces copied in. Each copied file keeps its licence notice, and versions are pinned.

### Her face and body

| Part | From | Licence | What it gives |
|---|---|---|---|
| Showing a 3D anime character in Chrome | [three.js](https://github.com/mrdoob/three.js) and [three-vrm](https://github.com/pixiv/three-vrm) 3.7.0 | MIT | The standard way to load and move VRM characters |
| Body and face engine | [open-annie](https://github.com/rehan-remade/open-annie) at `1a3aebf` | Code Apache-2.0, its 63 body clips CC0 | Idle, listening, talking hands, nods, glances, 22 faces and a laughing movement |
| More moods and better blinking | [manyaki-companion](https://github.com/NAMAN-VERMA-02/manyaki-companion) at `0f9b53d` | MIT, code only | Blush, wink, shy and embarrassed looks, and a background mood that builds and fades |
| Head and eyes that turn together, and a safety wrapper for the mouth | [airi](https://github.com/moeru-ai/airi) at `f09ef8f` | MIT | Two small files |
| Mouth shapes from the sound of her voice | [pyoko](https://github.com/tsubaki39/pyoko) 0.5.0 | MIT or Apache-2.0 | The right vowel about 70% of the time in our offline tests, against about 50% for the next best tool on the same recordings |
| Hearing the user laugh | [MediaPipe audio](https://www.npmjs.com/package/@mediapipe/tasks-audio) 1.5.0 with YAMNet | Apache-2.0 | Runs in Chrome in about 5 ms a check |
| Bigger, more natural laughs, later | [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) | MIT | Recorded laughing movements, to be converted once |

What we take from open-annie still needs work. Its laugh lasts about two seconds whatever the sound does, and the laughing face is weak, so a stronger one that follows the sound comes from our own test. It also looks at you over 80% of the time, which can feel like staring, so eye contact is set for each woman.

### Situations and review

| Part | From | Licence | What it gives |
|---|---|---|---|
| Shape of a situation file | [scenariolab](https://github.com/LReed2144/scenariolab) at `2c45a1a` | MIT | Setting, goal, hidden need, what warms or cools her |
| Private thoughts shown afterwards, a day that changes | [OpenAmika](https://github.com/n8watkins/OpenAmika) | MIT, ideas only | Her character, voice and art are not used |

### Looked at and left out

- **aituber-kit** and **Open-LLM-VTuber-Web:** their licences limit commercial use.
- **ChatVRM, amica, lobe-vidol:** older face code that jumps between moods. Some of their character files forbid sharing.
- **Mixamo animations:** the raw files can't be shared in a public project.
- **Four conversation-practice apps with no licence:** ideas only, no code.

## What the face test showed

A throwaway page, built only to check the idea. It ran in Chrome without a graphics card, with a stand-in character.

- Talking, blinking, glancing, smiling and laughing all work together in one page.
- With the sound off, the laugh still reads as a laugh.
- Cutting in stopped her sound in about 12 ms, and her mouth closed within a quarter of a second.
- The laugh detector noticed 39 of 40 recorded laughs after about 0.3 seconds of laughing, with no false alarm in calm speech. Its settings were chosen on those same recordings, and it hasn't been tried on lively speech or a real microphone, so expect a bit less.
- The mouth is the weakest part. It closes properly on p, b and m well under half the time, so that gets its own rule. During a laugh, lip sync kept her mouth shut in about a third of the loud moments, so her mouth follows the loudness then.
- None of the free sample women looked clearly adult. The five characters get made in VRoid Studio instead.
- Not tested yet: speed on a real graphics card, real speakers, and echo.

## Facts behind the characters and the feedback

Every line was opened and checked in December 2026. "Design choice" means nothing we found backs it, so it is a decision, not a fact.

### Real conversations

- **Reddit is out as a data source.** It stopped taking new requests for its data on 31 October 2026, and what is left of public access ends in March 2027 ([summary](https://redditwatch.org/issues/reddit-rss-shutdown-public-api-closure-2026)). Its [user agreement](https://ag.ny.gov/sites/default/files/social-media-policy-report/2026-q1q2-reddit-inc-policy-1.pdf) bans scraping, and its [data terms](https://redditinc.com/policies/data-api-terms) bar using posts to train AI without permission. Reading threads yourself and writing your own notes is fine.
- **CANDOR** is 1,656 recorded video chats between strangers, free after a request that a person approves ([BetterUp](https://www.betterup.com/blog/candor-conversations-between-strangers)). Its licence bars sharing the recordings or imitating a participant, so this project only uses numbers from it.
  - A typical turn is 18 words, and the usual gap between turns is about a third of a second ([paper](https://arxiv.org/pdf/2403.15615v4)).
  - People make about 1,000 small listening sounds ("yeah", "mm-hm") per hour of talk ([paper](https://pmc.ncbi.nlm.nih.gov/articles/PMC10065445/)).
  - With strangers, silences over 2 seconds go with feeling less connected ([paper](https://pmc.ncbi.nlm.nih.gov/articles/PMC9985966)).
- **Speed dating:** 947 recorded four-minute dates between 110 graduate students ([paper](https://sites.socsci.uci.edu/~lpearl/courses/readings/McFarlandEyAl2013_SocialBonding.pdf)).
  - Women felt more of a click when men showed appreciation, stayed with her topics and cut in to show they understood. Filler questions went with less of one.
  - How people talked explained only 7.5% of it. Good talk helps but does not decide the outcome.
  - Another team read the same dates and found that follow-up questions helped ([paper](https://gwern.net/doc/psychology/novelty/2017-huang.pdf)), and a third [disagreed](https://pmc.ncbi.nlm.nih.gov/articles/PMC6857721). It is one small group, so these are tips, and the app never scores the number of questions.
- **Laughing at the same time** went with dating interest in 51 pairs of strangers ([paper](https://doi.org/10.1177/1474704915598918)). It is a link, not proof that one causes the other.
- **People underrate how much the other person liked them** ([paper](https://doi.org/10.1177/0956797618783714)). The review says so when it fits.

### Goals and children

- In the US, 59% of childless women in their twenties expect to have a child, 43% in their thirties and 10% in their forties ([CDC, 2022 to 2023](https://cdc.gov/nchs/products/databriefs/db560.htm)).
- 61% of single US women aged 18 to 39 were looking for dates or a relationship, against 29% of those 40 and over ([Pew, 2019](https://www.pewresearch.org/social-trends/wp-content/uploads/sites/3/2020/08/PSDT_08.20.20.dating-relationships.full_.report.pdf)).
- Surveys from Mexico and Europe ask different questions of different groups, so they can't be put side by side with the US numbers.
- **Design choice:** how women from Mexico, Ireland, Poland or France talk on a date, and how age changes it. We found no source. Someone from each place should read her character once.

### Does practice with feedback work?

- Practice plus AI feedback beat practice alone for 94 beginner counsellors, and with practice alone their empathy got worse ([trial](https://arxiv.org/html/2505.02428)).
- AI feedback between conversations clearly improved how much empathy 968 people showed in text chats ([trial](https://arxiv.org/html/2603.15245v2)).
- There is some carry-over to real people: 30 autistic people gave more empathetic replies in natural conversation after about four weeks ([trial](https://doi.org/10.1007/s10803-025-06734-x)).
- For social anxiety, practising with real people still beat practising with virtual ones ([trial](https://doi.org/10.1016/j.brat.2015.12.016)).
- Nobody has shown that practice like this improves real dating, and every AI trial we found used typed chat. That is why each review ends with one small thing to try with a real person.
