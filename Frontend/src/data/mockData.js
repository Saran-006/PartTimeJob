const mockJobDetails = [
    {
      id: 'job-501',
      title: 'Help us refresh our café menu',
      description_preview: 'Give our seasonal café menu a clean, welcoming look.',
      description:
        'We are looking for a creative designer to give our seasonal menu a clean, welcoming look.',
      requirements:
        'Comfortable with Canva or Figma. Please share a link to one design you have worked on.',
      skills: ['Canva', 'Graphic design', 'Instagram'],
      duration: { value: 3, unit: 'HOUR' },
      pay_amount: 120000,
      currency: 'INR',
      work_mode: 'REMOTE',
      location: null,
      recruiter: {
        id: 'user-ravi',
        display_name: 'Ravi Menon',
        avatar_url: null,
        bio: 'Runs a neighbourhood café and loves good design.',
      },
      status: 'OPEN',
      request_deadline: '2026-12-17T12:00:00Z',
      expires_at: '2026-12-18T12:00:00Z',
      viewer: { is_owner: false, my_request_status: null, allowed_actions: ['REQUEST'] },
    },
    {
      id: 'job-502',
      title: 'Shoot a few product photos',
      description_preview: 'Photograph a small collection of handmade candles this weekend.',
      description:
        'Need someone local to photograph a small collection of handmade candles this weekend.',
      requirements:
        'Bring a phone or camera that takes clear photos. Natural-light experience is a plus.',
      skills: ['Photography', 'Photo editing'],
      duration: { value: 1, unit: 'DAY' },
      pay_amount: 250000,
      currency: 'INR',
      work_mode: 'ON_SITE',
      location: 'Indiranagar, Bengaluru',
      recruiter: {
        id: 'user-meera',
        display_name: 'Meera Shah',
        avatar_url: null,
        bio: 'I make small-batch home fragrances.',
      },
      status: 'OPEN',
      request_deadline: '2026-12-18T12:00:00Z',
      expires_at: '2026-12-20T12:00:00Z',
      viewer: { is_owner: false, my_request_status: null, allowed_actions: ['REQUEST'] },
    },
    {
      id: 'job-503',
      title: 'Tidy up a small React website',
      description_preview: 'A few responsive layout fixes for a student community website.',
      description:
        'A few responsive layout fixes and small polish items for a student community website.',
      requirements:
        'Comfortable with React and CSS. The work is well-scoped and beginner-friendly.',
      skills: ['React', 'CSS', 'JavaScript'],
      duration: { value: 5, unit: 'HOUR' },
      pay_amount: 180000,
      currency: 'INR',
      work_mode: 'REMOTE',
      location: null,
      recruiter: {
        id: 'user-arjun',
        display_name: 'Arjun Nair',
        avatar_url: null,
        bio: 'Building useful tools for students.',
      },
      status: 'OPEN',
      request_deadline: '2026-12-18T12:00:00Z',
      expires_at: '2026-12-20T12:00:00Z',
      viewer: { is_owner: false, my_request_status: null, allowed_actions: ['REQUEST'] },
    },
    {
      id: 'job-504',
      title: 'Help organise our weekend book stall',
      description_preview: 'Arrange books and welcome visitors at our community stall.',
      description:
        'We need a friendly extra pair of hands to arrange books and welcome visitors at our community stall.',
      requirements: 'Be available Saturday morning and enjoy chatting with people.',
      skills: ['Customer service', 'Organisation'],
      duration: { value: 4, unit: 'HOUR' },
      pay_amount: 90000,
      currency: 'INR',
      work_mode: 'ON_SITE',
      location: 'Jubilee Hills, Hyderabad',
      recruiter: {
        id: 'user-tara',
        display_name: 'Tara Reddy',
        avatar_url: null,
        bio: 'Volunteer with a neighbourhood reading group.',
      },
      status: 'OPEN',
      request_deadline: '2026-12-19T12:00:00Z',
      expires_at: '2026-12-21T12:00:00Z',
      viewer: { is_owner: false, my_request_status: null, allowed_actions: ['REQUEST'] },
    },
    {
      id: 'job-505',
      title: 'Make a simple launch flyer',
      description_preview: 'Create a cheerful flyer for a new neighbourhood café.',
      description:
        'I am getting ready to open a small neighbourhood café and could use a cheerful flyer for our first week.',
      requirements:
        'A clear eye for layout and readable type. Experience with Canva or Figma is helpful.',
      skills: ['Canva', 'Layout', 'Illustration'],
      duration: { value: 2, unit: 'HOUR' },
      pay_amount: 100000,
      currency: 'INR',
      work_mode: 'REMOTE',
      location: null,
      recruiter: {
        id: 'user-asha',
        display_name: 'Asha Kumar',
        avatar_url: null,
        bio: 'ECE student, curious maker, and part-time frontend developer.',
      },
      status: 'OPEN',
      request_deadline: '2026-12-19T12:00:00Z',
      expires_at: '2026-12-21T12:00:00Z',
      viewer: { is_owner: true, my_request_status: null, allowed_actions: ['MANAGE_REQUESTS'] },
    },
];

export const initialJobSearchResponse = {
  items: mockJobDetails.map((job) => ({
    id: job.id,
    title: job.title,
    description_preview: job.description_preview,
    duration: job.duration,
    pay_amount: job.pay_amount,
    currency: job.currency,
    work_mode: job.work_mode,
    location: job.location,
    recruiter: job.recruiter,
    status: job.status,
    skills: job.skills,
  })),
  next_cursor: null,
  has_more: false,
};

export const initialJobDetailResponses = mockJobDetails.map((job) => ({ job }));

export const currentUserResponse = {
  user: {
    id: 'user-asha',
    display_name: 'Asha Kumar',
    email: 'asha.kumar@example.com',
    phone: '+91 98765 43210',
    avatar_url: null,
    bio: 'ECE student, curious maker, and part-time frontend developer.',
    skills: ['React', 'TypeScript', 'Figma'],
    profile_complete: true,
  },
};

export const conversationListResponse = {
  items: [
    {
      id: 'chat-800',
      job_id: 'job-501',
      job_title: 'Help us refresh our café menu',
      status: 'ACTIVE',
      expires_at: '2026-12-20T12:00:00Z',
      participant: { id: 'user-ravi', display_name: 'Ravi Menon', avatar_url: null },
      last_message: {
        text: 'The references look great, thank you!',
        created_at: '2026-12-14T15:30:00Z',
      },
      unread_count: 2,
    },
    {
      id: 'chat-801',
      job_id: 'job-502',
      job_title: 'Shoot a few product photos',
      status: 'ACTIVE',
      expires_at: '2026-12-20T12:00:00Z',
      participant: { id: 'user-meera', display_name: 'Meera Shah', avatar_url: null },
      last_message: {
        text: 'Would Saturday morning work for you?',
        created_at: '2026-12-13T10:00:00Z',
      },
      unread_count: 0,
    },
    {
      id: 'chat-802',
      job_id: 'job-503',
      job_title: 'Tidy up a small React website',
      status: 'EXPIRED',
      expires_at: '2026-12-12T12:00:00Z',
      participant: { id: 'user-arjun', display_name: 'Arjun Nair', avatar_url: null },
      last_message: {
        text: 'Thanks again for your help!',
        created_at: '2026-12-12T10:00:00Z',
      },
      unread_count: 0,
    },
  ],
  next_cursor: null,
};

export const conversationDetails = {
  'chat-800': {
    chat: {
      id: 'chat-800',
      job_id: 'job-501',
      assignment_id: 'asgn-800',
      status: 'ACTIVE',
      created_at: '2026-12-14T09:05:00Z',
      expires_at: '2026-12-20T12:00:00Z',
      other_participant: { id: 'user-ravi', display_name: 'Ravi Menon', avatar_url: null },
    },
  },
  'chat-801': {
    chat: {
      id: 'chat-801',
      job_id: 'job-502',
      assignment_id: 'asgn-801',
      status: 'ACTIVE',
      created_at: '2026-12-13T09:05:00Z',
      expires_at: '2026-12-20T12:00:00Z',
      other_participant: { id: 'user-meera', display_name: 'Meera Shah', avatar_url: null },
    },
  },
  'chat-802': {
    chat: {
      id: 'chat-802',
      job_id: 'job-503',
      assignment_id: 'asgn-802',
      status: 'EXPIRED',
      created_at: '2026-12-10T09:05:00Z',
      expires_at: '2026-12-12T12:00:00Z',
      other_participant: { id: 'user-arjun', display_name: 'Arjun Nair', avatar_url: null },
    },
  },
};

export const initialMessageHistory = {
  'chat-800': {
    items: [
      { id: 'msg-1', chat_id: 'chat-800', sender_id: 'user-ravi', text: 'Hi Asha! Thanks for taking a look at the menu brief.', created_at: '2026-12-14T15:20:00Z' },
      { id: 'msg-2', chat_id: 'chat-800', sender_id: 'user-asha', text: 'Of course. I have a couple of ideas for the seasonal section.', created_at: '2026-12-14T15:28:00Z' },
      { id: 'msg-3', chat_id: 'chat-800', sender_id: 'user-ravi', text: 'The references look great, thank you!', created_at: '2026-12-14T15:30:00Z' },
    ],
    next_cursor: null,
  },
  'chat-801': {
    items: [
      { id: 'msg-4', chat_id: 'chat-801', sender_id: 'user-meera', text: 'Would Saturday morning work for you?', created_at: '2026-12-13T10:00:00Z' },
    ],
    next_cursor: null,
  },
  'chat-802': {
    items: [
      { id: 'msg-5', chat_id: 'chat-802', sender_id: 'user-arjun', text: 'Thanks again for your help!', created_at: '2026-12-12T10:00:00Z' },
    ],
    next_cursor: null,
  },
};

export const activeJobsByRole = {
  WORKING: {
    role: 'WORKING',
    items: [
      {
        job_id: 'job-420',
        title: 'Write captions for a bakery launch',
        recruiter: { id: 'user-neha', display_name: 'Neha Verma' },
        status: 'IN_PROGRESS',
        pay_amount: 150000,
        currency: 'INR',
        duration: { value: 4, unit: 'HOUR' },
        expires_at: '2026-12-19T12:00:00Z',
        started_at: '2026-12-18T20:00:00Z',
      },
    ],
    next_cursor: null,
  },
  RECRUITING: {
    role: 'RECRUITING',
    items: [
      {
        job_id: 'job-505',
        title: 'Make a simple launch flyer',
        status: 'OPEN',
        request_count: 2,
        pay_amount: 100000,
        currency: 'INR',
        expires_at: '2026-12-21T12:00:00Z',
      },
    ],
    next_cursor: null,
  },
};

export const jobRequestsByJob = {
  'job-505': {
    job_id: 'job-505',
    items: [
      {
        request_id: 'req-901',
        status: 'PENDING',
        message: 'I have a few menu designs I can share and can get started today.',
        created_at: '2026-12-14T13:00:00Z',
        already_working: false,
        worker: {
          id: 'user-kabir',
          display_name: 'Kabir Singh',
          avatar_url: null,
          bio: 'Visual design student who enjoys making small businesses look their best.',
          skills: ['Canva', 'Illustration', 'Branding'],
        },
      },
      {
        request_id: 'req-902',
        status: 'PENDING',
        message: 'Happy to make both print and social versions.',
        created_at: '2026-12-13T13:00:00Z',
        already_working: true,
        worker: {
          id: 'user-diya',
          display_name: 'Diya Bose',
          avatar_url: null,
          bio: 'Freelance designer with a soft spot for food and hospitality projects.',
          skills: ['Figma', 'Typography', 'Social media'],
        },
      },
    ],
    next_cursor: null,
  },
};

export const jobHistoryResponse = {
  items: [
    {
      assignment_id: 'asgn-301',
      job_id: 'job-220',
      title: 'Landing page fixes',
      role: 'WORKER',
      status: 'COMPLETED',
      completed_at: '2026-11-20T15:00:00Z',
      pay_amount: 80000,
      currency: 'INR',
    },
    {
      assignment_id: 'asgn-302',
      job_id: 'job-221',
      title: 'Campus event registration',
      role: 'RECRUITER',
      status: 'CANCELLED',
      completed_at: '2026-10-02T15:00:00Z',
      pay_amount: 0,
      currency: 'INR',
    },
  ],
  next_cursor: null,
};

export const transactionHistoryResponse = {
  items: [
    {
      id: 'txn-1001',
      payment_id: 'pay-601',
      job_id: 'job-220',
      type: 'JOB_PAYMENT',
      amount: 80000,
      currency: 'INR',
      status: 'SUCCEEDED',
      created_at: '2026-11-20T15:00:00Z',
    },
    {
      id: 'txn-1002',
      payment_id: 'pay-602',
      job_id: 'job-221',
      type: 'REFUND',
      amount: 50000,
      currency: 'INR',
      status: 'REFUNDED',
      created_at: '2026-10-03T15:00:00Z',
    },
  ],
  next_cursor: null,
};
