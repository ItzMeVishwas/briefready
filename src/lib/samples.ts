export interface Sample {
  id: string;
  title: string;
  description: string;
  text: string;
}

export const SAMPLES: readonly Sample[] = [
  {
    id: "case-1",
    title: "One-line request",
    description: "Case 1: benchmark",
    text: "Build a modern website quickly",
  },
  {
    id: "case-2",
    title: "Salon WhatsApp",
    description: "Case 2: chat message",
    text: "Hey, need a simple landing page with a booking form for my salon ASAP. Make it look clean and mobile-friendly. Let's launch next week if possible.",
  },
  {
    id: "case-3",
    title: "Coaching email",
    description: "Case 3: email",
    text: "We want to revamp our coaching institute site before admissions open. Need course pages, student testimonials, and WhatsApp inquiry button. Keep the UI fresh and user-friendly.",
  },
  {
    id: "case-4",
    title: "What to leave out",
    description: "Case 4: negation",
    text: "Need a booking form for my salon. Don't include a blog or newsletter.",
  },
];
