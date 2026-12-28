import type { Lang } from '@urcade/sdk'

/** Used when the model is off, late or wrong. Two answers each, written the way people type at a party. */
export type Backup = { question: string; answers: readonly [string, string] }

export const questions: Record<Lang, readonly Backup[]> = {
  bg: [
    { question: 'Кое е най-безсмисленото нещо, за което даде пари тази година?', answers: ['карта за фитнес, ходих два пъти', 'лампа, която свети само в лилаво'] },
    { question: 'С какво извинение си тръгваш рано от купон?', answers: ['кучето е само вкъщи, а аз нямам куче', 'утре ставам рано, казвам го и в събота'] },
    { question: 'Какво правиш, когато уж работиш от вкъщи?', answers: ['мърдам мишката от време на време', 'пералня, готвене и една среща без камера'] },
    { question: 'Кой от нас би издържал най-дълго без телефон и защо?', answers: ['никой, на петата минута ще се скараме', 'който и сега си го забравя навсякъде'] },
    { question: 'Какво никога не бива да се казва на първа среща?', answers: ['майка ми вече те хареса', 'бившите ми казваха същото'] },
    { question: 'Ако спечелиш от лотарията, на кого няма да кажеш?', answers: ['на никого от тази стая', 'на братовчедите, те и сами ще разберат'] },
    { question: 'Коя е най-лошата идея, която ти идва след полунощ?', answers: ['да пиша на бившите', 'да пържа картофи'] },
    { question: 'Какво има в хладилника ти в момента?', answers: ['половин лимон и мляко от миналия месец', 'три вида горчица и нищо за ядене'] },
    { question: 'За какво лъжеш най-често?', answers: ['че тръгвам, а още съм под душа', 'че не съм видял съобщението'] },
    { question: 'Какво заглавие ще има книгата за твоята година?', answers: ['пак закъснях', 'от понеделник започвам'] },
    { question: 'Кой навик на някого от нас те дразни най-много?', answers: ['гласови съобщения по пет минути', 'няма да казвам, седи до мен'] },
    { question: 'С коя песен ще те изгонят от караоке?', answers: ['с всяка, проблемът не е в песента', 'нещо на лили иванова, още на втория куплет'] },
    { question: 'Какъв закон въвеждаш, ако си президент за един ден?', answers: ['никакви срещи преди десет', 'понеделник отпада'] },
    { question: 'Кое е най-странното нещо, което ядеш с удоволствие?', answers: ['чипс със сладолед', 'студена пица на закуска, даже я предпочитам'] },
    { question: 'Какво ще накараш двойника си да върши вместо теб?', answers: ['да ходи на работа и на родови срещи', 'да вдига телефона'] },
    { question: 'Коя е най-голямата лъжа, в която вярваше като дете?', answers: ['че дъвката стои седем години в корема', 'че камионът за сладолед свири, когато свърши'] },
    { question: 'Какво ще намерят археолозите в стаята ти след хиляда години?', answers: ['кабели, за които никой не знае за какво са', 'седем чаши и един чорап'] },
    { question: 'Кой от нас ще стане известен и с какво?', answers: ['някой с клип, който е трябвало да изтрие', 'всички заедно, в новините в осем'] },
    { question: 'Коя безполезна суперсила искаш да имаш?', answers: ['да знам кога ще дойде асансьорът', 'винаги да уцелвам правилната страна на usb'] },
    { question: 'Какво обещаваш всяка Нова година и никога не го правиш?', answers: ['да пия повече вода', 'да си лягам преди дванайсет'] },
  ],
  en: [
    { question: 'What is the most pointless thing you paid for this year?', answers: ['gym membership, went twice', 'a lamp that only does purple'] },
    { question: 'What is your excuse for leaving a party early?', answers: ['dog is home alone. i dont have a dog', 'early start tomorrow, even on a saturday'] },
    { question: 'What do you really do when you work from home?', answers: ['wiggle the mouse now and then', 'laundry, lunch and one call with camera off'] },
    { question: 'Who here would last longest without a phone, and why?', answers: ['nobody, wed be fighting in 5 minutes', 'whoever keeps losing it already'] },
    { question: 'What should nobody ever say on a first date?', answers: ['my mum already likes you', 'thats what my ex said'] },
    { question: 'If you won the lottery, who would you not tell?', answers: ['anyone in this room', 'my cousins, theyd find out anyway'] },
    { question: 'What is your worst idea after midnight?', answers: ['texting my ex', 'deep frying something'] },
    { question: 'What is in your fridge right now?', answers: ['half a lemon and old milk', 'three mustards and no food'] },
    { question: 'What do you lie about most often?', answers: ['im on my way. im in the shower', 'that i didnt see the message'] },
    { question: 'What is the title of the book about your year?', answers: ['late again', 'starting monday'] },
    { question: 'Which habit of someone here annoys you most?', answers: ['five minute voice messages', 'not saying, theyre sitting next to me'] },
    { question: 'Which song would get you thrown out of karaoke?', answers: ['any, the song isnt the problem', 'bohemian rhapsody, about a minute in'] },
    { question: 'You are president for a day. What is your one law?', answers: ['no meetings before ten', 'mondays are cancelled'] },
    { question: 'What is the strangest thing you enjoy eating?', answers: ['crisps with ice cream', 'cold pizza for breakfast, i prefer it'] },
    { question: 'What would you make your clone do for you?', answers: ['work and family dinners', 'answer the phone'] },
    { question: 'What is the biggest lie you believed as a kid?', answers: ['gum stays in you for seven years', 'the ice cream van plays music when its out'] },
    { question: 'What will archaeologists find in your room in a thousand years?', answers: ['cables nobody can explain', 'seven mugs and one sock'] },
    { question: 'Which of us will get famous, and for what?', answers: ['someone with a video they shouldve deleted', 'all of us, on the evening news'] },
    { question: 'Which useless superpower do you want?', answers: ['knowing when the lift will come', 'always getting usb the right way round'] },
    { question: 'What do you promise every New Year and never do?', answers: ['drink more water', 'go to bed before twelve'] },
  ],
}

/** Answers that fit almost any question, for when the model can't answer one that a person wrote. */
export const anyAnswer: Record<Lang, readonly string[]> = {
  bg: [
    'зависи кой пита', 'без коментар, има свидетели', 'питайте ме пак след второто питие', 'честно, нямам идея',
    'това вече го обсъждахме миналия път', 'каквото и да кажа, ще се обърне срещу мен', 'по-добре да не знаете',
    'ще кажа само, че беше вторник', 'майка ми да не чете това', 'първото, което ми хрумна, не става за писане',
    'има снимки, но няма да ги видите', 'не бях аз', 'пак ли аз да почвам', 'два пъти, и двата по погрешка',
    'помня, но предпочитам да не помня', 'ами нормално, като всички', 'сложен въпрос за тоя час', 'пас',
    'знам, но няма да го напиша', 'това го пазя за сватбата на някого от вас',
  ],
  en: [
    'depends whos asking', 'no comment, there are witnesses', 'ask me again after the second drink', 'honestly no idea',
    'we already went over this last time', 'whatever i say will be used against me', 'better if you dont know',
    'all ill say is it was a tuesday', 'hope my mum never reads this', 'cant write the first thing i thought of',
    'there are photos, you wont see them', 'wasnt me', 'why do i always go first', 'twice, both by accident',
    'i remember but id rather not', 'the normal way, like everyone', 'hard question for this hour', 'pass',
    'i know but im not writing it', 'saving that one for a wedding speech',
  ],
}
