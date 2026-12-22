BEGIN;

INSERT INTO jobs (
    id, recruiter_id, recruiter_display_name, recruiter_avatar_url, recruiter_bio,
    recruiter_skills, title, description, requirements, skills, duration_value,
    duration_unit, pay_amount, currency, work_mode, location, request_deadline,
    expires_at, slots, status
) VALUES
    (
        'job-501', 'user-ravi', 'Ravi Menon', NULL,
        'Runs a neighbourhood cafe and loves good design.',
        ARRAY['Branding', 'Design'],
        'Help us refresh our cafe menu',
        'Give our seasonal cafe menu a clean, welcoming look.',
        'Comfortable with Canva or Figma. Share one design you have worked on.',
        ARRAY['Canva', 'Graphic design', 'Instagram'],
        3, 'HOUR', 120000, 'INR', 'REMOTE', NULL,
        NOW() + INTERVAL '2 days', NOW() + INTERVAL '5 days', 1, 'OPEN'
    ),
    (
        'job-502', 'user-meera', 'Meera Shah', NULL,
        'I make small-batch home fragrances.',
        ARRAY['Photography', 'Editing'],
        'Shoot a few product photos',
        'Photograph a small collection of handmade candles this weekend.',
        'Bring a phone or camera that takes clear photos.',
        ARRAY['Photography', 'Photo editing'],
        1, 'DAY', 250000, 'INR', 'ON_SITE', 'Indiranagar, Bengaluru',
        NOW() + INTERVAL '2 days', NOW() + INTERVAL '6 days', 1, 'OPEN'
    ),
    (
        'job-503', 'user-arjun', 'Arjun Nair', NULL,
        'Building useful tools for students.',
        ARRAY['React', 'CSS'],
        'Tidy up a small React website',
        'Make a few responsive layout fixes and small polish items.',
        'Comfortable with React and CSS.',
        ARRAY['React', 'CSS', 'JavaScript'],
        5, 'HOUR', 180000, 'INR', 'REMOTE', NULL,
        NOW() + INTERVAL '3 days', NOW() + INTERVAL '7 days', 1, 'OPEN'
    ),
    (
        'job-504', 'user-tara', 'Tara Reddy', NULL,
        'Volunteer with a neighbourhood reading group.',
        ARRAY['Organisation', 'Customer service'],
        'Help organise our weekend book stall',
        'Arrange books and welcome visitors at our community stall.',
        'Be available Saturday morning and enjoy chatting with people.',
        ARRAY['Customer service', 'Organisation'],
        4, 'HOUR', 90000, 'INR', 'ON_SITE', 'Jubilee Hills, Hyderabad',
        NOW() + INTERVAL '3 days', NOW() + INTERVAL '8 days', 1, 'OPEN'
    ),
    (
        'job-505', 'user-asha', 'Asha Kumar', NULL,
        'ECE student, curious maker, and frontend developer.',
        ARRAY['React', 'Figma'],
        'Make a simple launch flyer',
        'Create a cheerful flyer for a new neighbourhood cafe.',
        'A clear eye for layout and readable type.',
        ARRAY['Canva', 'Layout', 'Illustration'],
        2, 'HOUR', 100000, 'INR', 'REMOTE', NULL,
        NOW() + INTERVAL '4 days', NOW() + INTERVAL '9 days', 1, 'OPEN'
    ),
    (
        'job-506', 'user-neha', 'Neha Verma', NULL,
        'Founder of a small bakery and weekend market stall.',
        ARRAY['Writing', 'Social media'],
        'Write captions for our bakery launch',
        'Write short social captions for a bakery launch across Instagram and WhatsApp.',
        'Friendly writing style and basic understanding of social media.',
        ARRAY['Copywriting', 'Instagram', 'Food'],
        4, 'HOUR', 150000, 'INR', 'REMOTE', NULL,
        NOW() + INTERVAL '2 days', NOW() + INTERVAL '7 days', 1, 'OPEN'
    ),
    (
        'job-507', 'user-karthik', 'Karthik Rao', NULL,
        'Operations manager at a growing tutoring centre.',
        ARRAY['Excel', 'Operations'],
        'Clean up a spreadsheet of student leads',
        'Organise duplicate leads, add missing fields, and prepare a clean summary sheet.',
        'Comfortable using Google Sheets or Excel.',
        ARRAY['Google Sheets', 'Excel', 'Data cleaning'],
        3, 'HOUR', 110000, 'INR', 'REMOTE', NULL,
        NOW() + INTERVAL '2 days', NOW() + INTERVAL '6 days', 1, 'OPEN'
    ),
    (
        'job-508', 'user-sahana', 'Sahana Iyer', NULL,
        'Independent florist preparing for wedding season.',
        ARRAY['Floristry', 'Events'],
        'Pack flower arrangements for delivery',
        'Help label, pack, and organise fresh flower arrangements for local deliveries.',
        'Careful with fragile items and available in the morning.',
        ARRAY['Packaging', 'Flowers', 'Organisation'],
        1, 'DAY', 220000, 'INR', 'ON_SITE', 'Koramangala, Bengaluru',
        NOW() + INTERVAL '1 day', NOW() + INTERVAL '4 days', 1, 'OPEN'
    ),
    (
        'job-509', 'user-vikram', 'Vikram Singh', NULL,
        'Runs a small hardware supply business.',
        ARRAY['Retail', 'Operations'],
        'Photograph our shop inventory',
        'Take clear catalogue photos of around 30 hardware items and upload them.',
        'Own a phone with a good camera and be available at the shop.',
        ARRAY['Photography', 'Mobile camera', 'Cataloguing'],
        6, 'HOUR', 180000, 'INR', 'ON_SITE', 'Pune, Maharashtra',
        NOW() + INTERVAL '3 days', NOW() + INTERVAL '8 days', 1, 'OPEN'
    ),
    (
        'job-510', 'user-farhan', 'Farhan Ali', NULL,
        'Community organiser for a local sports club.',
        ARRAY['Events', 'Community'],
        'Help register players for a Sunday tournament',
        'Set up a registration desk and guide players through the check-in process.',
        'Clear communication and basic mobile form use.',
        ARRAY['Registration', 'Customer service', 'Sports'],
        5, 'HOUR', 95000, 'INR', 'ON_SITE', 'Salt Lake, Kolkata',
        NOW() + INTERVAL '2 days', NOW() + INTERVAL '5 days', 1, 'OPEN'
    ),
    (
        'job-511', 'user-priya', 'Priya Nambiar', NULL,
        'Teacher creating learning material for children.',
        ARRAY['Teaching', 'Design'],
        'Create printable classroom worksheets',
        'Convert short lesson topics into simple, printable worksheet layouts.',
        'Experience with Canva or Google Slides.',
        ARRAY['Canva', 'Education', 'Layout'],
        1, 'DAY', 200000, 'INR', 'REMOTE', NULL,
        NOW() + INTERVAL '4 days', NOW() + INTERVAL '10 days', 1, 'OPEN'
    ),
    (
        'job-512', 'user-aditya', 'Aditya Bose', NULL,
        'Early-stage app founder.',
        ARRAY['Product', 'Development'],
        'Test a mobile app and report bugs',
        'Run through key flows on Android and submit clear reproduction notes.',
        'Comfortable testing apps and taking screenshots.',
        ARRAY['QA testing', 'Android', 'Bug reporting'],
        6, 'HOUR', 140000, 'INR', 'REMOTE', NULL,
        NOW() + INTERVAL '3 days', NOW() + INTERVAL '8 days', 1, 'OPEN'
    ),
    (
        'job-513', 'user-lavanya', 'Lavanya Krishnan', NULL,
        'Architect managing residential renovation projects.',
        ARRAY['Architecture', 'Documentation'],
        'Convert sketches into a tidy measurement sheet',
        'Organise handwritten room measurements and prepare a clear review sheet.',
        'Good attention to detail and familiarity with spreadsheets.',
        ARRAY['Data entry', 'Excel', 'Architecture'],
        4, 'HOUR', 130000, 'INR', 'REMOTE', NULL,
        NOW() + INTERVAL '2 days', NOW() + INTERVAL '7 days', 1, 'OPEN'
    ),
    (
        'job-514', 'user-rahul', 'Rahul Kapoor', NULL,
        'Local fitness coach running small group sessions.',
        ARRAY['Fitness', 'Video'],
        'Edit a 60-second workout reel',
        'Trim clips, add captions, and export a vertical reel for social media.',
        'Use CapCut or a similar mobile/video editing tool.',
        ARRAY['Video editing', 'CapCut', 'Social media'],
        3, 'HOUR', 160000, 'INR', 'REMOTE', NULL,
        NOW() + INTERVAL '3 days', NOW() + INTERVAL '9 days', 1, 'OPEN'
    ),
    (
        'job-515', 'user-divya', 'Divya Mehta', NULL,
        'Boutique owner preparing a festive collection.',
        ARRAY['Retail', 'Merchandising'],
        'Tag and arrange a new clothing collection',
        'Sort clothes by size, attach tags, and arrange a neat stock display.',
        'Patient and organised with attention to labels.',
        ARRAY['Merchandising', 'Retail', 'Organisation'],
        1, 'DAY', 230000, 'INR', 'ON_SITE', 'Jaipur, Rajasthan',
        NOW() + INTERVAL '2 days', NOW() + INTERVAL '6 days', 1, 'OPEN'
    ),
    (
        'job-516', 'user-samarth', 'Samarth Gupta', NULL,
        'Startup founder building an operations dashboard.',
        ARRAY['Python', 'Automation'],
        'Write a script to rename uploaded PDFs',
        'Create a small script that applies a filename pattern and logs skipped files.',
        'Basic Python and file-handling knowledge.',
        ARRAY['Python', 'Automation', 'Scripting'],
        1, 'DAY', 240000, 'INR', 'REMOTE', NULL,
        NOW() + INTERVAL '5 days', NOW() + INTERVAL '12 days', 1, 'OPEN'
    ),
    (
        'job-517', 'user-ananya', 'Ananya Das', NULL,
        'Recruiter organising a small hiring fair.',
        ARRAY['Recruiting', 'Events'],
        'Check candidates in at a hiring fair',
        'Welcome candidates, verify registrations, and direct them to interview rooms.',
        'Professional communication and punctual arrival.',
        ARRAY['Event support', 'Customer service', 'Excel'],
        6, 'HOUR', 175000, 'INR', 'ON_SITE', 'Sector 62, Noida',
        NOW() + INTERVAL '2 days', NOW() + INTERVAL '5 days', 1, 'OPEN'
    ),
    (
        'job-518', 'user-isha', 'Isha Malhotra', NULL,
        'Food blogger documenting small restaurants.',
        ARRAY['Photography', 'Writing'],
        'Transcribe interview notes',
        'Convert voice recordings and rough notes into a clear interview transcript.',
        'Good English writing and careful listening.',
        ARRAY['Transcription', 'English', 'Editing'],
        4, 'HOUR', 120000, 'INR', 'REMOTE', NULL,
        NOW() + INTERVAL '3 days', NOW() + INTERVAL '9 days', 1, 'OPEN'
    ),
    (
        'job-519', 'user-rohan', 'Rohan Dey', NULL,
        'Small electronics repair shop owner.',
        ARRAY['Customer service', 'Retail'],
        'Update store listings from a stock sheet',
        'Add stock availability and prices to a shop listing spreadsheet.',
        'Comfortable with Google Sheets and simple product details.',
        ARRAY['Data entry', 'Google Sheets', 'Retail'],
        5, 'HOUR', 100000, 'INR', 'REMOTE', NULL,
        NOW() + INTERVAL '2 days', NOW() + INTERVAL '7 days', 1, 'OPEN'
    ),
    (
        'job-520', 'user-meghana', 'Meghana Joshi', NULL,
        'Animal shelter volunteer coordinator.',
        ARRAY['Volunteering', 'Operations'],
        'Help prepare a donation drive',
        'Sort donated supplies, label boxes, and maintain a simple inventory count.',
        'Available for a few hours and comfortable handling packages.',
        ARRAY['Organisation', 'Inventory', 'Volunteering'],
        5, 'HOUR', 85000, 'INR', 'ON_SITE', 'Kothrud, Pune',
        NOW() + INTERVAL '1 day', NOW() + INTERVAL '6 days', 1, 'OPEN'
    )
ON CONFLICT (id) DO UPDATE SET
    uid = EXCLUDED.recruiter_id,
    recruiter_id = EXCLUDED.recruiter_id,
    recruiter_display_name = EXCLUDED.recruiter_display_name,
    recruiter_avatar_url = EXCLUDED.recruiter_avatar_url,
    recruiter_bio = EXCLUDED.recruiter_bio,
    recruiter_skills = EXCLUDED.recruiter_skills,
    title = EXCLUDED.title,
    description = EXCLUDED.description,
    requirements = EXCLUDED.requirements,
    skills = EXCLUDED.skills,
    duration_value = EXCLUDED.duration_value,
    duration_unit = EXCLUDED.duration_unit,
    pay_amount = EXCLUDED.pay_amount,
    currency = EXCLUDED.currency,
    work_mode = EXCLUDED.work_mode,
    location = EXCLUDED.location,
    request_deadline = EXCLUDED.request_deadline,
    expires_at = EXCLUDED.expires_at,
    slots = EXCLUDED.slots,
    status = EXCLUDED.status,
    updated_at = NOW();

INSERT INTO job_requests (
    request_id, job_id, worker_id, worker_display_name, worker_avatar_url,
    worker_bio, worker_skills, status, message
) VALUES
    (
        'req-901', 'job-505', 'user-kabir', 'Kabir Singh', NULL,
        'Visual design student who enjoys making small businesses look their best.',
        ARRAY['Canva', 'Illustration', 'Branding'],
        'PENDING', 'I have a few menu designs I can share and can get started today.'
    ),
    (
        'req-902', 'job-505', 'user-diya', 'Diya Bose', NULL,
        'Freelance designer with a soft spot for food and hospitality projects.',
        ARRAY['Figma', 'Typography', 'Social media'],
        'PENDING', 'Happy to make both print and social versions.'
    ),
    (
        'req-903', 'job-501', 'user-kabir', 'Kabir Singh', NULL,
        'Visual design student who enjoys making small businesses look their best.',
        ARRAY['Canva', 'Graphic design'],
        'PENDING', 'I would be happy to refresh the cafe menu.'
    )
ON CONFLICT (request_id) DO UPDATE SET
    job_id = EXCLUDED.job_id,
    worker_id = EXCLUDED.worker_id,
    worker_display_name = EXCLUDED.worker_display_name,
    worker_avatar_url = EXCLUDED.worker_avatar_url,
    worker_bio = EXCLUDED.worker_bio,
    worker_skills = EXCLUDED.worker_skills,
    status = EXCLUDED.status,
    message = EXCLUDED.message,
    updated_at = NOW();

COMMIT;
