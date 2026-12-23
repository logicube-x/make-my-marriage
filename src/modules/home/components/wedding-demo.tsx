import { DashboardPreview } from '@/modules/home/components/dashboard-preview';

const events = [
  { name: 'Mehendi', day: 12, time: '4:00 PM', venue: 'Courtyard Lawns', dot: 'bg-secondary' },
  {
    name: 'Sangeet',
    day: 13,
    time: '7:30 PM',
    venue: 'The Grand Ballroom',
    dot: 'bg-on-tertiary-container',
  },
  {
    name: 'Wedding',
    day: 14,
    time: '10:30 AM',
    venue: 'Heritage Pavilion',
    dot: 'bg-primary-container',
  },
  {
    name: 'Reception',
    day: 15,
    time: '7:00 PM',
    venue: 'Riverfront Gardens',
    dot: 'bg-primary-fixed-dim',
  },
];

const tasks = [
  { name: 'Confirm wedding venue', owner: 'Kabir', done: true },
  { name: 'Finalise invitation cards', owner: 'Riya', done: false },
  { name: 'Confirm photographer', owner: 'Arjun', done: true },
  { name: 'Review guest list', owner: 'Meera', done: false },
];

const members = [
  {
    name: 'Riya',
    role: 'Organiser',
    focus: 'Invitation cards',
    avatar: 'bg-primary-container text-on-primary',
  },
  {
    name: 'Kabir',
    role: 'Organiser',
    focus: 'Venue & catering',
    avatar: 'bg-secondary text-on-secondary',
  },
  {
    name: 'Meera',
    role: 'Admin',
    focus: 'Decorations',
    avatar: 'bg-secondary-container text-on-secondary-fixed-variant',
  },
  {
    name: 'Arjun',
    role: 'Admin',
    focus: 'Photography',
    avatar: 'bg-tertiary-fixed text-on-tertiary-fixed',
  },
];

function Overview() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
      <div className="p-3 min-[360px]:p-5 rounded-2xl border border-outline-variant/60 bg-surface-container-lowest">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-title-md text-on-surface">Upcoming Events</h3>
          <span className="text-label-md text-secondary">4 functions</span>
        </div>
        <div className="space-y-3">
          {events.map(({ name, day, dot }) => (
            <div
              key={name}
              className="flex items-center justify-between py-2 border-b border-outline-variant/40 last:border-b-0"
            >
              <div className="flex items-center gap-3">
                <span className={`size-2 rounded-full ${dot}`} />
                <span className="text-label-lg">{name}</span>
              </div>
              <span className="text-body-sm text-on-surface-variant">{day} February</span>
            </div>
          ))}
        </div>
      </div>

      <div className="p-3 min-[360px]:p-5 rounded-2xl border border-outline-variant/60 bg-surface-container-lowest">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-title-md text-on-surface">Task Progress</h3>
          <span className="text-label-md text-primary-container">69%</span>
        </div>
        <p className="text-body-sm text-on-surface-variant mb-3">18 of 26 tasks completed</p>
        <div className="w-full h-2 rounded-full bg-surface-container-high overflow-hidden mb-5">
          <div className="h-full bg-primary-container rounded-full" style={{ width: '69%' }}></div>
        </div>
        <p className="text-label-sm uppercase tracking-wider text-outline mb-2.5">UPCOMING TASKS</p>
        <ul className="space-y-2.5">
          {tasks.map(({ name, done }) => (
            <li key={name} className="flex items-center gap-2.5 text-body-sm">
              <span
                className={`symbol text-[16px] ${done ? 'text-primary-container' : 'text-outline'}`}
                aria-hidden="true"
              >
                {done ? 'check_box' : 'check_box_outline_blank'}
              </span>
              <span className="sr-only">{done ? 'Completed' : 'Pending'}</span>
              {name}
            </li>
          ))}
        </ul>
      </div>

      <div className="p-3 min-[360px]:p-5 rounded-2xl border border-outline-variant/60 bg-surface-container-lowest">
        <h3 className="text-title-md text-on-surface mb-4">Guest Overview</h3>
        <div className="grid grid-cols-2 gap-3">
          <div className="p-3 rounded-xl bg-surface-container-low">
            <p className="text-headline-sm text-on-surface">120</p>
            <p className="text-body-sm text-on-surface-variant">Families invited</p>
          </div>
          <div className="p-3 rounded-xl bg-secondary-container/40">
            <p className="text-headline-sm text-primary-container">84</p>
            <p className="text-body-sm text-on-secondary-fixed-variant">Attending</p>
          </div>
          <div className="p-3 rounded-xl bg-surface-container-low">
            <p className="text-headline-sm text-on-surface">12</p>
            <p className="text-body-sm text-on-surface-variant">Declined</p>
          </div>
          <div className="p-3 rounded-xl bg-surface-container-low">
            <p className="text-headline-sm text-on-surface">24</p>
            <p className="text-body-sm text-on-surface-variant">Awaiting response</p>
          </div>
        </div>
      </div>

      <div className="p-3 min-[360px]:p-5 rounded-2xl border border-outline-variant/60 bg-surface-container-lowest">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-title-md text-on-surface">Family Team</h3>
          <span className="text-label-md text-on-surface-variant">4 members</span>
        </div>
        <div className="space-y-3">
          {members.map(({ name, role, avatar, focus }) => (
            <div key={name} className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <span
                  className={`size-8 shrink-0 rounded-full flex items-center justify-center text-label-md ${avatar}`}
                >
                  {name[0]}
                </span>
                <div>
                  <p className="text-label-lg">{name}</p>
                  <p className="text-body-sm text-on-surface-variant">{focus}</p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-surface-container text-on-surface-variant text-label-sm">
                {role}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Events() {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h3 className="text-title-md text-on-surface">Wedding Functions</h3>
        <span className="px-3 py-1.5 rounded-xl bg-primary-container text-on-primary text-label-md">
          + Add event
        </span>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {events.map(({ name, day, time, venue }) => (
          <div
            key={name}
            className="p-4 rounded-2xl border border-outline-variant/60 bg-surface-container-low/40"
          >
            <span className="text-label-sm text-secondary">
              {day} FEBRUARY 2027 · {time}
            </span>
            <h4 className="text-title-md mt-1">{name}</h4>
            <p className="text-body-sm text-on-surface-variant mt-1">{venue}, Ahmedabad</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function Tasks() {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h3 className="text-title-md text-on-surface">Checklist &amp; Responsibilities</h3>
        <span className="text-body-sm text-on-surface-variant">18 of 26 completed</span>
      </div>
      <div className="divide-y divide-outline-variant/40 border border-outline-variant/60 rounded-2xl overflow-hidden">
        {tasks.map(({ name, owner, done }) => (
          <div
            key={name}
            className="flex items-center justify-between gap-2 p-4 bg-surface-container-lowest"
          >
            <div className="flex items-center gap-3">
              <span
                className={`symbol ${done ? 'text-primary-container' : 'text-outline'}`}
                aria-hidden="true"
              >
                {done ? 'check_circle' : 'radio_button_unchecked'}
              </span>
              <span className="sr-only">{done ? 'Completed' : 'Pending'}</span>
              <span className={done ? 'text-on-surface-variant line-through' : undefined}>
                {name}
              </span>
            </div>
            <span
              className={`px-2.5 py-1 rounded-full text-label-sm ${done ? 'bg-secondary-container/50 text-on-secondary-fixed-variant' : 'bg-surface-container text-on-surface-variant'}`}
            >
              {owner}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Guests() {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h3 className="text-title-md text-on-surface">Family Guest List</h3>
        <span className="text-body-sm text-on-surface-variant">120 families invited</span>
      </div>
      <div className="border border-outline-variant/60 rounded-2xl overflow-x-auto">
        <table className="w-full min-w-[420px] text-left border-collapse">
          <thead className="bg-surface-container-low text-label-sm uppercase text-on-surface-variant">
            <tr>
              <th className="py-3 px-4">Family</th>
              <th className="py-3 px-4">Functions</th>
              <th className="py-3 px-4">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline-variant/40 text-body-sm">
            <tr>
              <td className="py-3 px-4 font-medium text-on-surface">Sharma Family (4)</td>
              <td className="py-3 px-4 text-on-surface-variant">All 4 events</td>
              <td className="py-3 px-4">
                <span className="px-2.5 py-0.5 rounded-full bg-secondary-container text-on-secondary-fixed-variant text-label-sm">
                  Attending
                </span>
              </td>
            </tr>
            <tr>
              <td className="py-3 px-4 font-medium text-on-surface">Patel Family (3)</td>
              <td className="py-3 px-4 text-on-surface-variant">Wedding, Reception</td>
              <td className="py-3 px-4">
                <span className="px-2.5 py-0.5 rounded-full bg-secondary-container text-on-secondary-fixed-variant text-label-sm">
                  Attending
                </span>
              </td>
            </tr>
            <tr>
              <td className="py-3 px-4 font-medium text-on-surface">Mehta Family (2)</td>
              <td className="py-3 px-4 text-on-surface-variant">Sangeet, Wedding</td>
              <td className="py-3 px-4">
                <span className="px-2.5 py-0.5 rounded-full bg-surface-container text-on-surface-variant text-label-sm">
                  Awaiting
                </span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Expenses() {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h3 className="text-title-md text-on-surface">Payment History</h3>
        <span className="text-label-lg text-primary-container">Total paid: ₹55,000</span>
      </div>
      <div className="divide-y divide-outline-variant/40 border border-outline-variant/60 rounded-2xl overflow-hidden">
        {[
          ['Venue deposit', 'Kabir', '₹30,000'],
          ['Flowers', 'Meera', '₹8,500'],
          ['Photography', 'Arjun', '₹16,500'],
        ].map(([item, payer, amount]) => (
          <div
            key={item}
            className="flex items-center justify-between p-4 bg-surface-container-lowest"
          >
            <div>
              <p className="text-label-lg">{item}</p>
              <p className="text-body-sm text-on-surface-variant">Paid by {payer}</p>
            </div>
            <span className="text-label-lg">{amount}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function WeddingDemo() {
  return (
    <DashboardPreview
      panels={{
        Overview: <Overview />,
        Events: <Events />,
        Tasks: <Tasks />,
        Guests: <Guests />,
        Expenses: <Expenses />,
      }}
    />
  );
}
