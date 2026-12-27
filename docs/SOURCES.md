# Sources

What this project reuses, and the research behind the plan. Last checked 24 December 2026.

## Code to reuse

New project, new code, with these pieces copied in. Each copied file keeps its licence notice, and files we change say so. The licence and notice texts are copied in too. Versions are pinned.

### Her face and body

| Part | From | Licence | What it gives |
|---|---|---|---|
| Showing a 3D anime character in Chrome | [three.js](https://github.com/mrdoob/three.js) and [three-vrm](https://github.com/pixiv/three-vrm) 3.7.0 | MIT | The standard way to load and move VRM characters |
| Body and face engine | [open-annie](https://github.com/rehan-remade/open-annie) at `1a3aebf` | Code Apache-2.0, its 63 body clips CC0 | Idle, listening, talking hands, nods, glances, 22 faces and a laughing movement |
| More moods and better blinking | [manyaki-companion](https://github.com/NAMAN-VERMA-02/manyaki-companion) at `0f9b53d` | MIT, code only | Blush, wink, shy and embarrassed looks, and a background mood that builds and fades |
| Head and eyes that turn together, and a safety wrapper for the mouth | [airi](https://github.com/moeru-ai/airi) at `f09ef8f` | MIT | Two small files |
| Mouth shapes from the sound of her voice | [pyoko](https://github.com/tsubaki39/pyoko) 0.5.0 | MIT or Apache-2.0 | The right vowel about 70% of the time in our offline tests, against about 50% for the next best tool on the same recordings |
| Hearing the user laugh | [MediaPipe audio](https://www.npmjs.com/package/@mediapipe/tasks-audio) 1.5.0 with YAMNet | Apache-2.0 | Runs in Chrome in about 5 ms a check. It tries to send usage numbers to Google, so its files stay on your PC and the page blocks outside addresses |
| Bigger, more natural laughs, later | [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) | MIT | Recorded laughing movements, to be converted once |

What we take from open-annie still needs work. Its laugh lasts about two seconds whatever the sound does, and the laughing face is weak, so a stronger one that follows the sound comes from our own test. It also looks at you over 80% of the time, which can feel like staring, so eye contact is set for each woman.

### Her AI, her voice and the listening

| Part | From | Licence | What it gives |
|---|---|---|---|
| Her AI, and the review | [Gemma 4 12B](https://huggingface.co/google/gemma-4-12B-it-qat-q4_0-gguf), Google's own 4-bit file, 7 GB | Apache-2.0 | Fits on a 16 GB card with room to spare. No login needed |
| The AI it's tested against | Qwen3.5 9B | Apache-2.0 | Gives in about half as often, but talks too long |
| Running the AI on an AMD card | [llama.cpp](https://github.com/ggml-org/llama.cpp), its Vulkan build for Windows | MIT | Every memory setting is ours to choose, and the app can end it at once |
| Your words to text | [whisper.cpp](https://github.com/ggml-org/whisper.cpp) | MIT | Runs without the graphics card |
| Noticing that someone is speaking | [Silero VAD](https://github.com/snakers4/silero-vad) | MIT | Runs in Chrome |
| Knowing when you've finished | [Smart Turn](https://github.com/pipecat-ai/smart-turn) | BSD-2-Clause | 17 to 32 MB, runs without the graphics card. An 8 MB version is right about 1% less often |
| Her voice, live | [Pocket TTS](https://github.com/kyutai-labs/pocket-tts) | Code MIT, model CC BY 4.0 | Copying a voice needs a free Hugging Face login. Playing a finished voice doesn't |
| Making a voice read English with its own accent, once | [OmniVoice](https://github.com/k2-fsa/OmniVoice) | Code Apache-2.0, model CC BY-NC | Voices made with it are for private use only. It can also invent a voice, but was only trained for that in English and Chinese, so an invented Polish one is a gamble |
| Inventing a voice, once | [Qwen3-TTS](https://github.com/QwenLM/Qwen3-TTS) | Apache-2.0 | Invents English, French and Spanish speakers, but not Polish ones. Its guide and OmniVoice's don't cover AMD cards. The one route we found is [audio.cpp](https://github.com/0xShug0/audio.cpp/discussions/1103), where one person ran both on an older AMD card under Windows 11 |
| Her laughs, once | OmniVoice, or [Chatterbox](https://github.com/resemble-ai/chatterbox) | Chatterbox: MIT, no longer maintained | Many tries each, and the best few are kept |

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
- **Bigger AIs:** Gemma 4 26B fills 14 of the card's 16 GB, and Qwen4 35B needs about 20 GB of normal memory.
- **Ministral 3 14B:** bigger than Gemma 4 12B, and it did poorly at keeping replies short. **Remixes with the refusals taken out** are left out too.
- **Ollama and LM Studio:** easier to set up, but they waste memory on this kind of PC, see [Keeping her light](#keeping-her-light). Ollama is the backup.

## Where each voice comes from

Each voice is made once, before the first talk, and stays on your PC. Nothing is final until it's been heard.

| Voice | For | What we know about permission | Credit |
|---|---|---|---|
| Invented voices | Kayla, Hélène and Zofia, backup for Mariana | Copies nobody | None |
| [Kyutai's donated voices](https://huggingface.co/kyutai/tts-voices) | Mariana ("Andrea") | The clearest yes. Every donor [read aloud](https://github.com/kyutai-labs/unmute/blob/main/unmute/tts/voice_donation.py) "I consent to my voice being used for voice cloning." Public domain (CC0). Donors can change their mind, and anyone using a clip has to keep checking the list. If a clip goes, the voice we made from it goes too | Unmute Voice Donation Project |
| [Jenny](https://github.com/dioco-group/jenny-tts-dataset) | Aoife | Recorded for computer voices. The licence covers apps that speak with her voice, as long as they name her | "Jenny (Dioco)", shown in the app |
| [Gosia](https://github.com/OHF-Voice/voice-datasets) | Zofia, only after a yes | Recorded for free computer voices and given to the public domain (CC0). Copying isn't mentioned | Nabu Casa Voice Datasets |

- **Not used:** Common Voice and a set of English learners from Mexico, because both forbid cloning. One of Pocket TTS's ready-made voices, "lola", comes from Common Voice, so it's out too. LibriVox, EdAcc and the Speech Accent Archive are only for training your ear, because nobody there was asked. [SIWIS](https://datashare.ed.ac.uk/handle/10283/2353) and [VCTK](https://datashare.ed.ac.uk/handle/10283/3443) were recorded for computer voices, but nothing we found shows the speakers agreed to be copied.
- **Accents can fade.** People report that Pocket TTS [weakens strong ones](https://github.com/kyutai-labs/pocket-tts/issues/152). A loud, clear clip of up to 30 seconds helped one developer.
- **OmniVoice says** a copied voice keeps [the accent of its own language](https://github.com/k2-fsa/OmniVoice#readme). We found no test of OmniVoice with Polish, Spanish or French speakers. In [a test of another tool](https://arxiv.org/html/2610.29351), French and Spanish speakers were copied into English, and a program found only faint traces of their own language. That doesn't settle how strong the accent sounds to a person, so listening decides.
- **Age isn't pitch.** Women of 40 to 45 had the same pitch as women of 20 to 25, spoke slightly slower, and still sounded about 11 years older ([study](https://www.frontiersin.org/journals/psychology/articles/10.3389/fpsyg.2016.01814/full), Swedish speakers). So the older characters need a mature speaker, not a lower voice.

## What we know about her AI

- **Speed:** on an RX 7800 XT it wrote 54 word pieces a second and started after about 0.7 seconds ([two runs sent in by users](https://llm-bench.io/hardware/rx-7800-xt)). The page doesn't say if that was on Windows.
- **It gives in too easily.** In a test with fact questions, a written line said "I know" and gave a wrong answer. It took that answer over in 44% of cases, or 57% if the line before made the person sound knowledgeable. With "I guess" it was 9 to 24%. The average of 32 AIs was 40 to 50%, and Qwen3.5 9B did it in 21 to 29% ([paper, table 9](https://arxiv.org/html/2612.12830)).
- **We found no result we could read** for it staying in character through a long talk, flirting lightly, getting bored or leaving. One roleplay ranking lists it, but we could only find its writing score. Only step 2 can show the rest.
- **Short replies aren't proven either,** so the app cuts her off after three sentences.
- **As a reviewer:** in one small study, two smaller AIs matched at least one of two trained raters on 90% and 74% of about 20 checklist points about exercise coaching. The two raters matched each other on 75%. The AIs had two chances to match, so this doesn't show they judge as well as a person. The AIs made up 18 of 906 quotes, and a simple check caught them ([paper](https://arxiv.org/abs/2612.30902)). Nobody has tested this on dates, so a quote shows where a point came from, not that it's fair.

## Keeping her light

Added up from parts measured on different PCs. Nobody has run them all at once yet.

| Part | Normal memory | Graphics card |
|---|---|---|
| Her AI | about 1.9 GB | about 8 GB |
| Listening | 0.2 to 0.3 GB | none |
| Her voice | 0.3 GB | none |
| Her page in Chrome | 0.5 to 0.7 GB | up to 0.5 GB |
| Windows itself | already in use | 1 to 2 GB |
| **Together** | **about 3 GB** | **9 to 11 GB** |

The settings that matter, all from [llama.cpp's manual](https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md):

- `--load-mode none`: without it, Windows can keep a second copy of the AI in normal memory, about 7 GB.
- `--cache-ram 0`: without it, up to 8 GB of old talks are kept.
- `--ctx-checkpoints 2`: without it, up to 32 save points of about 0.3 GB each are kept.
- `-ngl all --fit off`: llama.cpp never puts part of the AI in normal memory by itself, and stops with an error if the card refuses. Windows can still move part of it if something else fills the card, so the app also checks the card's free memory before a talk.
- `-c 8192 -np 1`: one talk at a time. Twenty minutes of talking fills about half of that.
- `--cors-origins localhost`: without it, any website open in your browser could try to use her AI while it runs. The app's own Windows program also answers only the app's page.

Ollama doesn't use the first three settings by default, so it can waste memory in all three ways. One user reports that LM Studio can't switch off the second copy on Windows ([bug report](https://github.com/lmstudio-ai/lmstudio-bug-tracker/issues/2520)). Some AMD drivers from 2026 could move an idle AI into normal memory. An AMD developer says 26.9.2 fixes it, and one user there saw it fixed ([report](https://github.com/ROCm/TheRock/issues/7221)). Nobody there named the RX 7800 XT, so the newer driver is a precaution.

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
- For social anxiety, small trials disagree. In [one](https://doi.org/10.1016/j.brat.2015.12.016), practising with real people beat practising with virtual ones. In [another](https://doi.org/10.1192/bjp.bp.116.184234), the virtual practice did better.
- Nobody has shown that practice like this improves real dating, and every AI trial we found used typed chat. That is why each review ends with one small thing to try with a real person.
