const questions = [
  {
    question: 'Can I start planning before our wedding date is finalised?',
    answer:
      'Yes. Start with tentative details, build your guest list and checklists, and update dates or venues anytime.',
  },
  {
    question: 'Can both families collaborate on the same wedding?',
    answer:
      'Yes. Both families can join one shared workspace with Organiser and Admin roles to divide tasks, manage events, and track RSVPs together.',
  },
  {
    question: 'Do guests need to create an account or download an app?',
    answer:
      'No. Guests simply open their private invitation link in any browser to view event details, submit event-wise RSVPs, get directions, or watch the live stream.',
  },
  {
    question: 'Can we invite different guests to different functions?',
    answer:
      'Yes. Each family invitation is personalised so guests only see and RSVP for the specific functions they are invited to.',
  },
  {
    question: 'How does expense tracking work?',
    answer:
      'You can record every payment in INR, note who paid, and view a clear running total of all wedding expenses in one place.',
  },
  {
    question: 'How long are wedding photos available?',
    answer:
      'Event-specific photo galleries remain available for 6 months after your wedding, with individual photo downloads enabled for you and your guests.',
  },
  {
    question: 'Can we control which guest photos appear in the gallery?',
    answer:
      'Yes. Organisers can review and approve guest photo submissions before they are visible to everyone in the shared album.',
  },
  {
    question: 'Is our wedding information private?',
    answer:
      'Yes. Your wedding workspace, guest list, live stream, and photo albums are private and accessible only to invited family members and guests.',
  },
];

export function FrequentlyAskedQuestions() {
  return (
    <section className="py-20 md:py-24" id="faqs">
      <div className="max-w-[840px] mx-auto px-6">
        <h2 className="font-display text-headline-lg-mobile md:text-headline-lg text-on-surface text-center mb-12">
          Frequently asked questions.
        </h2>
        <div
          className="divide-y divide-outline-variant/60 border-t border-b border-outline-variant/60"
          id="faq-accordion"
        >
          {questions.map(({ question, answer }, index) => (
            <details key={question} open={index === 0} className="group py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-left text-title-md text-on-surface [&::-webkit-details-marker]:hidden">
                {question}
                <span
                  aria-hidden="true"
                  className="symbol text-primary-container group-open:hidden"
                >
                  add
                </span>
                <span
                  aria-hidden="true"
                  className="symbol text-primary-container hidden group-open:inline-block"
                >
                  remove
                </span>
              </summary>
              <p className="mt-3 text-body-md text-on-surface-variant">{answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
