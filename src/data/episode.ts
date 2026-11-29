export type Who = "rick" | "kevin" | "deb";
export type Setting = "booth" | "stadium" | "locker" | "practice";

export type Line = { who: Who; text: string };
export type Segment = {
  setting: Setting;
  location: string;
  screen: string;
  lines: Line[];
};

export const CAST: Record<Who, { name: string; role: string; color: string }> = {
  rick: { name: "Rick Dunleavy", role: "Host", color: "#dc2626" },
  kevin: { name: "Kevin Marsh", role: "Analytics", color: "#2563eb" },
  deb: { name: "Deb Kowalski", role: "Field reporter", color: "#0d9488" },
};

export const EPISODE = {
  league: "Little Jerusalem",
  week: 12,
  title: "Eleven straight",
  segments: [
    {
      setting: "booth",
      location: "LJR Studios",
      screen: "FERNSBY: 11 STRAIGHT",
      lines: [
        { who: "rick", text: "Welcome back to the Little Jerusalem Report, the only show covering twelve of the dumbest motherfuckers ever handed a draft board." },
        { who: "kevin", text: "Tony Fernsby is 5 and 17, Rick. Eleven straight losses." },
        { who: "rick", text: "ELEVEN! His team is called Tony Fernsby the FOURTH. Four generations of that family, and this is the one who got the fucking internet." },
        { who: "kevin", text: "If he'd set his lineup by throwing his phone down a flight of stairs, he'd have seven wins. Deb is live at his stadium." },
      ],
    },
    {
      setting: "stadium",
      location: "Tony Fernsby IV Stadium",
      screen: "",
      lines: [
        { who: "deb", text: "Thanks, Kevin. I'm outside Tony Fernsby the Fourth Stadium, which is, and I want to be precise here, on fucking fire." },
        { who: "deb", text: "Fans have been out here for eleven weeks. One man told me he'd rather sit through his own divorce again." },
        { who: "deb", text: "Tony signed Austin Ekeler on Sunday and cut him by Wednesday. Ekeler has had longer relationships with gas station sushi. Back to you." },
      ],
    },
    {
      setting: "booth",
      location: "LJR Studios",
      screen: "WALLER: 15 MINUTES",
      lines: [
        { who: "rick", text: "Speaking of commitment issues. SUNDY. Signed Darren Waller at 4:46. Cut him at 5:01. FIFTEEN MINUTES!" },
        { who: "kevin", text: "Five roster moves in a week. He is 10 and 12." },
        { who: "rick", text: "I've taken shits with more follow-through! Deb, get in that locker room!" },
      ],
    },
    {
      setting: "locker",
      location: "Bower Rangers locker room",
      screen: "",
      lines: [
        { who: "deb", text: "I'm in the Bower Rangers locker room, where a man is already unscrewing Darren Waller's nameplate. It was up for fifteen minutes. The glue is still wet." },
        { who: "deb", text: "Players here tell me they've stopped unpacking. One of them is living out of his car, on purpose." },
      ],
    },
    {
      setting: "practice",
      location: "ZGliv training facility",
      screen: "",
      lines: [
        { who: "deb", text: "Now I'm at Zack's practice facility, where our own league host picked up three wide receivers and a quarterback in four days." },
        { who: "deb", text: "He cut one of them after three days. The kid hadn't found the bathroom yet. Zack is 8 and 14." },
        { who: "deb", text: "Next door is Joe Nelson's field. He dropped Aaron Rodgers and signed nobody. The team still doesn't have a name. Joe, blink twice, you lazy fuck." },
      ],
    },
    {
      setting: "booth",
      location: "LJR Studios",
      screen: "THE FLEECER: 17-5",
      lines: [
        { who: "kevin", text: "Meanwhile, Jack is 17 and 5 on eleven straight wins, with a team called The Fleecer." },
        { who: "rick", text: "Which means every one of you got robbed and said THANK YOU." },
        { who: "rick", text: "Phones are open. Tony, call in and explain yourself, you absolute fucking catastrophe. Goodnight!" },
      ],
    },
  ] as Segment[],
};
