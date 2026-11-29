/**
 * Built-in Demo Generator Engine for VyaparStudio AI.
 * Produces tailored Hinglish, Hindi, English, Marathi, and Gujarati marketing assets
 * without requiring an external API key.
 */

const CATEGORY_PRESETS = {
  salon: {
    label: 'Salon & Beauty',
    painPoint: 'shaadi ya party ke liye instant glow aur styling',
    broll: 'Before/After hair transformation clip, close-up mirror shot, smiling client',
    hashtags: '#SalonIndia #GlowUp #HairTransformation #BridalMakeup #LocalBusinessIndia',
  },
  cafe: {
    label: 'Cafe & Food',
    painPoint: 'shaam ki craving aur doston ke saath chill spot',
    broll: 'Sizzling plate slow-mo, cheese pull, cold coffee pour, happy friends table',
    hashtags: '#FoodieIndia #CafeVibes #StreetFoodLove #WeekendCravings #SupportLocal',
  },
  boutique: {
    label: 'Boutique & Fashion',
    painPoint: 'budget mein designer look aur festive outfits',
    broll: '3-outfit transition reel, fabric close-up, twirl shot in natural light',
    hashtags: '#EthnicWear #IndianFashion #BoutiqueStyle #FestiveCollection #OOTDIndia',
  },
  gym: {
    label: 'Gym & Fitness',
    painPoint: 'consistency na rehna aur fast fat-loss guidance',
    broll: 'Morning workout montage, trainer spotting form, transformation progress',
    hashtags: '#FitnessIndia #DesiFitness #GymMotivation #WeightLossJourney #FitIndia',
  },
  coaching: {
    label: 'Coaching & EdTech',
    painPoint: 'syllabus time par cover na hona aur exam tension',
    broll: 'Whiteboard trick explain, student notes close-up, mock test celebration',
    hashtags: '#ExamPrep #StudyTipsIndia #StudentLife #CareerGrowth #Coaching',
  },
  realestate: {
    label: 'Real Estate & Interiors',
    painPoint: 'bina hidden charges ke dream home dhoondhna',
    broll: 'Balcony sunrise walkthrough, living room wide pan, key handover shot',
    hashtags: '#DreamHomeIndia #RealEstateIndia #HomeTour #PropertyDeals #InteriorDesign',
  },
  creator: {
    label: 'Digital Creator / Freelancer',
    painPoint: 'kam time mein high-quality content aur clients paana',
    broll: 'Desk setup shot, screen recording overlay, talking-head with bold captions',
    hashtags: '#CreatorEconomy #ContentCreatorIndia #DigitalMarketing #ReelsTips #SideHustle',
  },
};

function getCategory(key) {
  return CATEGORY_PRESETS[key] || CATEGORY_PRESETS.creator;
}

function buildHook(language, businessName, offer, tone) {
  if (language === 'Hindi') {
    if (tone === 'urgent') return `"रुकिए! ${offer} सिर्फ़ आज के लिए है — मौका मत गंवाइए!"`;
    if (tone === 'luxury') return `"अगर आप प्रीमियम क्वालिटी चाहते हैं, तो ${businessName} आपके लिए ही बना है।"`;
    return `"ज़्यादातर लोग यह गलती करते हैं — लेकिन ${businessName} के पास इसका सही समाधान है!"`;
  }
  if (language === 'English') {
    if (tone === 'urgent') return `"Stop scrolling! ${offer} at ${businessName} ends soon — don't miss out."`;
    if (tone === 'luxury') return `"Elevate your everyday experience with ${businessName}'s signature collection."`;
    return `"Here is the 30-second secret ${businessName} customers swear by!"`;
  }
  if (language === 'Marathi') {
    return `"थांबा! ${businessName} कडून ${offer} फक्त मर्यादित काळासाठी — आजच लाभ घ्या!"`;
  }
  if (language === 'Gujarati') {
    return `"થોભો! ${businessName} પર ${offer} માત્ર થોડા સમય માટે જ છે — ચૂકશો નહીં!"`;
  }
  // Default: Hinglish
  if (tone === 'urgent') return `"Ruko! Agar aap ${offer} miss nahi karna chahte toh yeh 20 second zaroor dekho!"`;
  if (tone === 'funny') return `"Doston se zyada fast toh ${businessName} ka yeh offer khatam ho raha hai!"`;
  if (tone === 'luxury') return `"Jab quality aur style dono chahiye, toh sirf ${businessName} hi kyun?"`;
  return `"90% log yeh galti karte hain — par ${businessName} ke paas hai iska smart solution!"`;
}

export function generateReelScriptDemo(payload) {
  const businessName = (payload.businessName || 'Aapka Brand').trim();
  const categoryKey = payload.category || 'salon';
  const language = payload.language || 'Hinglish';
  const tone = payload.tone || 'relatable';
  const offer = (payload.offer || 'Flat 30% Festive Offer').trim();
  const city = (payload.city || 'aapke shehar').trim();
  const cat = getCategory(categoryKey);

  const hook = buildHook(language, businessName, offer, tone);

  let scenes;
  let caption;

  if (language === 'English') {
    scenes = [
      { time: '0–3s (Hook)', line: hook, visual: 'Fast zoom-in on product/face + bold yellow subtitle' },
      { time: '3–12s (Problem)', line: `Tired of struggling with ${cat.painPoint}? Most options in ${city} cost way too much or take forever.`, visual: cat.broll },
      { time: '12–23s (Solution + Offer)', line: `At ${businessName}, we are giving ${offer} with guaranteed quality and quick service.`, visual: 'Show 3 quick clips of happy customers & final result' },
      { time: '23–30s (CTA)', line: `DM us "OFFER" or tap the link in bio before slots fill up!`, visual: 'Point to caption + shop address overlay' },
    ];
    caption = `${offer} is LIVE at ${businessName} (${city})!\n\nSave this reel & share it with someone who needs this today. DM "OFFER" to book your slot!`;
  } else if (language === 'Hindi') {
    scenes = [
      { time: '0–3s (Hook)', line: hook, visual: 'सीधा कैमरे में देखकर बोलें + बड़ा बोल्ड टेक्स्ट' },
      { time: '3–12s (Problem)', line: `${city} में हर कोई ${cat.painPoint} चाहता है, लेकिन सही जगह ढूंढना मुश्किल होता है।`, visual: cat.broll },
      { time: '12–23s (Solution + Offer)', line: `${businessName} पर अभी चल रहा है ${offer}, वो भी बेहतरीन क्वालिटी के साथ।`, visual: 'प्रोडक्ट और खुश ग्राहकों के 3 छोटे क्लिप्स' },
      { time: '23–30s (CTA)', line: `आज ही हमें DM करें "OFFER" या बायो में दिए नंबर पर WhatsApp करें!`, visual: 'स्क्रीन पर शॉप का नाम और WhatsApp नंबर दिखाएं' },
    ];
    caption = `${businessName} (${city}) में आ गया है धमाकेदार ${offer}!\n\nइस रील को सेव करें और अपने दोस्तों के साथ शेयर करें। बुकिंग के लिए "OFFER" कमेंट या DM करें!`;
  } else {
    scenes = [
      { time: '0–3s (Hook)', line: hook, visual: 'Camera par close-up + bright caption text on screen' },
      { time: '3–12s (Problem)', line: `${city} mein sab log ${cat.painPoint} chahte hain, par sahi jagah aur sahi price nahi milta.`, visual: cat.broll },
      { time: '12–23s (Solution + Offer)', line: `Isliye ${businessName} laaya hai ${offer} — best quality aur fast service ke saath.`, visual: '3 fast transitions dikhayein (before/after ya product showcase)' },
      { time: '23–30s (CTA)', line: `Abhi comment ya DM karein "OFFER" — limited slots baaki hain!`, visual: 'Shop location + WhatsApp number end-card par' },
    ];
    caption = `${businessName} (${city}) par abhi chal raha hai ${offer}!\n\nIs reel ko save karo aur apne kisi friend ko tag karo jisko iski zaroorat hai. Book karne ke liye DM karein "OFFER"!`;
  }

  return {
    mode: 'demo',
    meta: { businessName, category: cat.label, language, tone },
    hook,
    scenes,
    caption,
    hashtags: `${cat.hashtags} #${city.replace(/\s+/g, '') || 'India'} #TrendingReels`,
    proTip: `First 3 seconds mein background music volume 15% rakhein aur voice clear rakhein — ${language} audience mein 2x retention milta hai.`,
  };
}

export function generateWhatsAppCopyDemo(payload) {
  const productName = (payload.productName || 'Signature Festive Combo').trim();
  const businessName = (payload.businessName || 'Aapka Store').trim();
  const price = (payload.price || '₹999').trim();
  const originalPrice = (payload.originalPrice || '₹1,499').trim();
  const benefit = (payload.benefit || 'Premium quality + Same-day delivery').trim();
  const language = payload.language || 'Hinglish';

  let broadcast;
  let catalogDesc;
  let followUps;

  if (language === 'English') {
    broadcast = `✨ *Special Offer from ${businessName}!* ✨\n\nIntroducing *${productName}* — built for ${benefit}.\n\n💥 Today's Price: *${price}* (MRP ~~${originalPrice}~~)\n🚚 Fast dispatch available!\n\nReply *"YES"* to lock your order before stock runs out!`;
    catalogDesc = `${productName} by ${businessName} delivers ${benefit}. Available now at an exclusive price of ${price} (down from ${originalPrice}). Limited batch available.`;
    followUps = [
      `Hi! Checking in — would you like us to reserve 1 piece of ${productName} at ${price} for you?`,
      `Good news! Free delivery is still active on ${productName} till 8 PM tonight.`,
      `Last few units left for ${productName}. Reply "BOOK" and we'll share the payment link!`,
    ];
  } else {
    broadcast = `✨ *${businessName} ka Special Dhamaka Offer!* ✨\n\nAb le aayein *${productName}* — ${benefit} ke saath!\n\n💥 Offer Price: Sirf *${price}* (MRP ~~${originalPrice}~~)\n⚡ Limited Stock Available!\n\nOrder book karne ke liye bas *"YES"* reply karein 👇`;
    catalogDesc = `${businessName} ka bestseller *${productName}* — ${benefit}. Ab special offer price ${price} mein uplabdh (actual MRP ${originalPrice}). Aaj hi order karein!`;
    followUps = [
      `Namaste! Kya aap ${productName} (${price}) book karna chahenge? Stock fast khatam ho raha hai.`,
      `Chhota reminder: Aaj raat 9 baje tak ${productName} par special offer valid hai!`,
      `Sirf kuch pieces baaki hain — "BOOK" reply karein aur hum instant payment/COD details bhej denge.`,
    ];
  }

  return {
    mode: 'demo',
    broadcast,
    catalogDesc,
    followUps,
  };
}

const CALENDAR_ANGLES = [
  { format: 'reel', tag: 'Viral Hook Reel', title: '3 Mistakes Customers Make', offerHint: 'Awareness + Soft Offer' },
  { format: 'poster', tag: 'Weekend Dhamaka', title: 'Weekend Special Deal Poster', offerHint: 'Flat 25% Off Weekend Only' },
  { format: 'whatsapp', tag: 'VIP Broadcast', title: 'Early-Bird WhatsApp Exclusive', offerHint: 'VIP Customer Bonus' },
  { format: 'reel', tag: 'Behind The Scenes', title: 'A Day Inside Our Business', offerHint: 'Trust & Quality Showcase' },
  { format: 'poster', tag: 'Flash Sale (24h)', title: '24-Hour Flash Deal Poster', offerHint: 'Limited Stock Offer' },
  { format: 'reel', tag: 'Transformation / Result', title: 'Before & After Client Story', offerHint: 'Social Proof Reel' },
  { format: 'whatsapp', tag: 'Combo Deal', title: 'Value Combo Catalog Blast', offerHint: 'Buy 1 Get 1 / Combo' },
  { format: 'reel', tag: 'Myth Buster', title: 'Sach vs Jhooth in Our Industry', offerHint: 'Educational Hook' },
  { format: 'poster', tag: 'Festive Greeting + Offer', title: 'Seasonal / Festive Celebration', offerHint: 'Festive Gift / Discount' },
  { format: 'reel', tag: 'FAQ Answer', title: 'Sabse Zyada Poocha Gaya Sawal', offerHint: 'DM "DETAILS" CTA' },
];

export function generateContentCalendarDemo(payload) {
  const businessName = (payload.businessName || 'Aapka Brand').trim();
  const categoryKey = payload.category || 'salon';
  const city = (payload.city || 'India').trim();
  const language = payload.language || 'Hinglish';
  const baseOffer = (payload.offer || 'Special Festive Offer').trim();
  const cat = getCategory(categoryKey);

  const start = new Date();
  const days = [];

  for (let i = 0; i < 30; i += 1) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const dateLabel = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', weekday: 'short' });
    const isWeekend = d.getDay() === 0 || d.getDay() === 6;
    const angle = CALENDAR_ANGLES[i % CALENDAR_ANGLES.length];

    let format = angle.format;
    let themeTag = angle.tag;
    if (isWeekend && i % 2 === 1) {
      format = 'poster';
      themeTag = 'Weekend Special';
    }

    const topic =
      i === 0
        ? `${baseOffer} Launch for ${city}`
        : `${angle.title} — ${cat.label} (${angle.offerHint})`;

    const hook =
      language === 'English'
        ? `"${businessName} in ${city}: ${topic} — don't miss today's update!"`
        : `"${city} walon! ${businessName} par ${topic} — aaj hi check karein!"`;

    days.push({
      day: i + 1,
      dateLabel,
      format,
      themeTag,
      topic,
      hook,
      offer: i % 3 === 0 ? baseOffer : angle.offerHint,
    });
  }

  return {
    mode: 'demo',
    businessName,
    category: cat.label,
    days,
  };
}
