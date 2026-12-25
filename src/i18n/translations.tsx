import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { EthiopianPaymentId, FishSpeciesId } from '../shared/gameCatalog';

export type AppLang = 'en' | 'am';

const LANG_STORAGE_KEY = 'alpha_treasure_lang';

function readStoredLang(): AppLang {
  if (typeof window === 'undefined') return 'en';
  try {
    const val = window.localStorage.getItem(LANG_STORAGE_KEY);
    return val === 'am' ? 'am' : 'en';
  } catch {
    return 'en';
  }
}

export const TRANSLATIONS = {
  en: {
    brandName: 'ALPHA TREASURE',
    brandTagline: '3D Fish Arcade',
    langNameEn: 'EN',
    langNameAm: 'አማ',
    langSwitchLabel: 'Switch language',

    // Mobile-only gate
    mobileOnlyTitle: 'Mobile Phones Only',
    mobileOnlyDesc:
      'ALPHA TREASURE is designed exclusively for portrait full-screen play on mobile phones. Open this link on your Android or iPhone to sign in, claim a seat, and play.',
    mobileUrlLabel: 'Game URL for Mobile Phone',
    copyLink: 'Copy Link',
    copied: 'Copied',
    operatorControls: 'Operator Controls',

    // Header & Arena HUD
    signInRegister: 'Sign In / Register',
    signOut: 'Sign Out',
    birrUnit: 'Birr',
    seatWord: 'Seat',
    spectating: 'Spectating',
    signInToPlay: 'Sign in to play',
    seatsBtn: 'Seats',
    exitBtn: 'Exit',
    unmuteAudio: 'Unmute audio',
    muteAudio: 'Mute audio',
    audioSettingsBtn: 'Audio settings',
    audioSettingsTitle: 'Audio Settings',
    audioSettingsSubtitle: 'Adjust volume levels separately for music, weapons, and coin wins.',
    closeAudioSettingsAria: 'Close audio settings',
    masterAudioLabel: 'Master Audio',
    audioEnabledState: 'On',
    audioMutedState: 'Muted',
    audioMutedNotice: 'Master audio is muted. Unmute above to hear changes.',
    bgMusicLabel: 'Background Music',
    bgMusicDesc: 'Best Gaming Music 2023 · EDM, Trap, Dubstep, House',
    weaponFireLabel: 'Weapon Fire',
    weaponFireDesc: 'Cannon shots, fish hits, and shot price upgrades',
    coinWinsLabel: 'Coin Wins',
    coinWinsDesc: 'Coin bursts, jackpots, bonus wheel, and boss alerts',
    testSoundBtn: 'Test',
    resetAudioDefaultsBtn: 'Reset Defaults',
    doneBtn: 'Done',
    exitArenaAria: 'Exit game screen',
    signInToClaimSeat: 'Sign In to Claim a Seat',
    pickSeatToFire: 'Pick a Seat to Fire',
    decreaseBetAria: 'Decrease shot price',
    increaseBetAria: 'Increase shot price',
    autoOn: 'Auto On',
    auto: 'Auto',
    lock: 'Lock',
    unlock: 'Unlock',
    cashBtn: 'Funds',

    // Canvas controls
    cannonAnalogAria: 'Cannon analog stick',
    aimCannonAria: 'Aim cannon',
    fireCannonAria: 'Fire cannon',
    moveCannon: 'Move Cannon',
    doubleCannon: 'Double Cannon',
    fireLabel: 'FIRE',
    overdriveLabel: '2X PWR',
    holdToShoot: 'Hold to Shoot',
    seatUpper: 'SEAT',
    insufficientBirrBanner: (needed: number, balance: number) =>
      `Need ${needed} Birr to shoot (Balance: ${balance.toLocaleString()} Birr).`,
    depositNowBtn: 'Deposit Birr',
    connectingSeatMsg: 'Connecting to game room, claiming seat...',
    seatOccupiedErr: 'That seat is already taken by another player.',
    dismissBtn: 'Dismiss',

    // Seat Selection Window
    mobileOnlyBadge: '9:16 Portrait',
    openWord: 'Open',
    holdWord: 'Hold',
    seatHeaderTitle: 'Take a Seat, Choose Shot Price & Start Play',
    seatHeaderSteps: '1. Pick your seat · 2. Choose even shot price (2–100 Birr) · 3. Tap Start Play.',
    closeSeatWindowAria: 'Close seat selection window',
    signedInAs: 'Signed in as',
    birrCashier: 'Deposit / Cash',
    playerAccountRequired: 'Player Account Required',
    playerAccountDesc: 'Sign in or register with your phone number to fund your wallet and claim a seat.',
    step1Title: 'Step 1 · Select Your Seat',
    pickASeat: 'Pick a seat',
    seatReady: (seatNum: number) => `Seat #${seatNum} Ready`,
    youTag: '(You)',
    openSeat: 'Open Seat',
    seatTaken: 'Seat Taken',
    takeSeat: 'Take Seat',
    signInShort: 'Sign In',
    occupied: 'Occupied',
    step2Title: 'Step 2 · Shot Price (Even: 2 – 100 Birr)',
    evenNumbersHint: 'Even numbers only (+2 Birr · Min 2, Max 100 Birr)',
    startPlay: 'Start Play',
    readyOnSeat: (seatNum: number, bet: number) => `Seat #${seatNum} Ready · ${bet} Birr / shot`,
    takeOpenSeatPrompt: 'Take an open seat above to enable Start Play',
    signInSeatPrompt: 'Sign in and take a seat to start play',
    fishGuide: 'Fish Guide',
    holdControls: 'Hold Controls',
    watchWithoutSeat: 'Watch Table Without Seat',
    sides: {
      bottom: 'bottom',
      top: 'top',
      left: 'left',
      right: 'right',
      table: 'table',
    },

    // Auth Panel
    closeAuthAria: 'Close sign in dialog',
    authShowcaseTitle: 'ALPHA TREASURE 3D',
    authShowcaseDesc:
      'Enter the 3D ocean table with up to 10 live players, lifelike sea creatures, instant Golden Dragon vault payouts, and direct Ethiopian Birr wallet.',
    multiplayerOceanArcade: 'Multiplayer Ocean Arcade',
    playerSignInTitle: 'Player Sign In',
    registerAccountTitle: 'Register Player Account',
    signInSubtitle: 'Sign in to claim a cannon seat and play with your Birr funds.',
    registerSubtitle: 'Register with your phone number, then add Birr via Telebirr, CBE Birr, or Safaricom to play.',
    signInTab: 'Sign In',
    registerTab: 'Register',
    phoneLabel: 'Phone Number (Used for Login & Withdrawals)',
    phonePlaceholder: '09xxxxxxxx or 07xxxxxxxx',
    seatNameLabel: 'Arcade Seat Name',
    seatNamePlaceholder: 'Displayed on your cannon (e.g. Abebe)',
    passwordLabel: 'Password',
    passwordPlaceholder: 'Minimum 6 characters',
    connecting: 'Connecting...',
    enterTableBtn: 'Enter Shared Ocean Table',
    createAccountBtn: 'Create Player Account',
    authFailed: 'Authentication failed.',
    serverUnreachable: 'Unable to reach the game server. Please try again.',

    // Cashier Modal
    cashierTitle: 'Ethiopia Wallet · Birr (ETB) Funds',
    closeCashierAria: 'Close cashier',
    balanceWord: 'Balance',
    tabDeposit: 'Deposit',
    tabWithdraw: 'Withdraw',
    tabLedger: 'Ledger',
    stepSelectMethod: '1. Select Payment Method & Send Birr',
    transferInstruction: (birr: string, provider: string) =>
      `Transfer ${birr} Birr via ${provider} to:`,
    copyNumber: 'Copy Number',
    stepDepositAmount: '2. Deposit Amount (Ethiopian Birr · 2–100 Birr per Shot)',
    customAmountLabel: 'Custom Amount (Birr)',
    fundsToAdd: 'Balance Added',
    stepTransferProof: '3. Transfer Proof (Required)',
    transferProofDesc:
      'After sending Birr, enter your SMS Transaction ID or upload a screenshot of the transfer message.',
    transactionIdLabel: 'Transaction ID',
    transactionIdPlaceholder: 'e.g. TXN94820183',
    screenshotLabel: 'Screenshot of Transfer Message',
    uploadScreenshotBtn: 'Upload Transfer Screenshot',
    screenshotAttached: 'Screenshot attached',
    removeScreenshotAria: 'Remove screenshot',
    submittingProof: 'Submitting Proof...',
    submitDepositBtn: (birr: string, provider: string) =>
      `Submit ${birr} Birr Deposit (${provider})`,
    selectPayoutMethod: 'Select Payout Method',
    withdrawBirrLabel: 'Amount to Withdraw in Birr (Min 50 Birr)',
    maxBtn: 'Max',
    registeredPhoneLabel: 'Registered Withdrawal Phone Number',
    noPhoneRegistered: 'No phone number registered',
    accountVerified: 'Account Verified',
    withdrawPhoneNote:
      'Withdrawal requests are sent to the operator to accept & pay exclusively to your registered phone number.',
    payoutAmountBirr: 'Requested Payout (Birr)',
    minWithdrawRequired: 'Minimum 50 Birr Required',
    enterRangeBirr: (maxStr: string) => `Enter 50 to ${maxStr} Birr`,
    submittingPayout: 'Submitting Request...',
    withdrawBirrBtn: (birr: string) => `Request Withdraw ${birr} Birr`,
    loadingLedger: 'Loading cashier ledger...',
    noTransactions: 'No deposit or withdrawal transactions recorded yet.',
    colType: 'Type',
    colProviderRef: 'Provider & Ref',
    colAmount: 'Amount',
    colStatus: 'Status',
    txIdPrefix: 'ID:',
    txToPrefix: 'To:',
    txTypes: {
      deposit: 'Deposit',
      withdraw: 'Withdraw',
    },
    txStatuses: {
      pending: 'Pending',
      completed: 'Completed',
      rejected: 'Rejected',
    },
    errInvalidImage: 'Please select a PNG, JPG, or WebP screenshot image.',
    errImageSize: 'Screenshot file size must be under 1.5 MB.',
    errProofRequired:
      'Please enter the Transaction ID or upload a screenshot of your transfer message.',
    errDepositFailed: 'Deposit submission failed.',
    errDepositAmount: 'Deposit amount must be between 10 Birr and 100,000 Birr.',
    errDepositNetwork: 'Unable to submit deposit proof.',
    okDepositSubmitted: (birr: string, provider: string) =>
      `Submitted ${birr} Birr via ${provider} for verification. Your balance updates as soon as approved.`,
    errWithdrawFailed: 'Withdrawal failed.',
    errWithdrawNetwork: 'Unable to complete withdrawal.',
    okWithdrawDone: (birr: string, provider: string, phone: string) =>
      `Withdrawal request of ${birr} Birr via ${provider} (${phone}) submitted. The operator will accept and send your payout.`,

    // Operator Modal
    operatorModalTitle: 'Operator Hold, Deposits & Payouts',
    operatorModalSubtitle: 'Hold percentage (20%–100%), seat capacity, deposit proofs & withdrawal payouts',
    closeOperatorAria: 'Close operator controls',
    tabHoldSeatsShort: 'Hold & Seats',
    tabHoldSeatsLong: 'Hold & Table',
    tabDepositsShort: (count: number) => `Deposits (${count})`,
    tabDepositsLong: (count: number) => `Deposits (${count} Pending)`,
    tabWithdrawalsShort: (count: number) => `Payouts (${count})`,
    tabWithdrawalsLong: (count: number) => `Withdrawals (${count} Pending)`,
    claimPasscodePrompt:
      'First-run setup: choose an Operator Passcode (min 6 characters) to lock and manage Hold %, seats, deposits, and withdrawal payouts.',
    envPasscodePrompt: 'Enter the configured OPERATOR_PASSCODE to access operator controls.',
    enterPasscodePrompt:
      'Enter your Operator Passcode to unlock profit, deposit & withdrawal payout controls.',
    claimNewPasscodeLabel: 'Claim New Operator Passcode',
    operatorPasscodeLabel: 'Operator Passcode',
    passcodePlaceholder: 'Enter passcode',
    verifying: 'Verifying...',
    claimPasscodeBtn: 'Claim Operator Passcode & Unlock',
    unlockOperatorBtn: 'Unlock Operator Panel',
    playingNow: 'Playing Now',
    playingNowSub: (online: number, cap: number) => `${online} online · ${cap} seats`,
    registeredPlayers: 'Registered Players',
    registeredPlayersSub: 'Total player accounts',
    totalWagered: 'Total Wagered',
    totalPaidOut: 'Total Paid Out',
    netHouseProfit: 'Net House Profit',
    actualHold: 'Actual Hold',
    holdControlTitle: 'Adjustable Hold Percentage (Profit Control)',
    holdControlDesc: 'Target House Hold: 20% (High Player Action) to 100% (Maximum Profit Lock)',
    holdPctLabel: (pct: number) => `${pct}% Hold`,
    playerRtpLabel: (rtp: number) => `${rtp}% Player RTP`,
    holdPresets: {
      20: '20% · Loose',
      35: '35% · Standard',
      50: '50% · Balanced',
      75: '75% · Tight',
      100: '100% · Max Hold',
    } as Record<number, string>,
    seatCapacityTitle: 'Multiplayer Table Capacity',
    seatedRatio: (active: number, cap: number) => `${active} / ${cap} Seated`,
    playersCount: (cap: number) => `${cap} Players`,
    editionCardTitle: 'ALPHA TREASURE · 3D Edition',
    editionCardDesc: 'Imperial Golden Dragon (250x Boss) · Instant In-Arena Bonus Vaults',
    activeBadge: 'Active',
    closeBtn: 'Close',
    applying: 'Applying...',
    applySettingsBtn: 'Apply Live Table Settings',
    noPendingDeposits: 'No Telebirr, CBE Birr, or Safaricom deposits submitted yet.',
    playerWord: 'Player',
    viewScreenshotTitle: 'View transfer screenshot',
    approveBtn: 'Approve',
    rejectBtn: 'Reject',
    errAuthFailed: 'Authorization failed.',
    errOpService: 'Failed to reach operator service.',
    errUpdateSettings: 'Unable to update room settings.',
    errNetworkSave: 'Network error saving configuration.',
    toastConfigUpdated: 'Room configuration updated live across all connected players.',
    errReviewDeposit: 'Failed to review deposit.',
    errNetworkReview: 'Network error reviewing deposit.',
    toastApproved: 'Deposit approved and added to player balance.',
    toastRejected: 'Deposit rejected.',
    noPendingWithdrawals: 'No player withdrawal requests submitted yet.',
    withdrawPhoneLabel: 'Player Phone:',
    withdrawAmountLabel: 'Payout Amount:',
    copyPhone: 'Copy Phone',
    acceptPayBtn: 'Accept & Pay',
    rejectRefundBtn: 'Reject & Refund',
    errReviewWithdraw: 'Failed to process withdrawal request.',
    errNetworkWithdrawReview: 'Network error processing withdrawal request.',
    toastWithdrawPaid: 'Withdrawal request accepted & marked as paid.',
    toastWithdrawRejected: 'Withdrawal rejected and Birr refunded to player balance.',
    refreshBtn: 'Refresh',
    errOperatorExpired: 'Operator session expired. Please enter your passcode again.',

    // Paytable Modal
    paytableTitle: 'Fish Guide & Imperial Boss Paytable',
    paytableSubtitle:
      'Payout = Shot Price (2–100 Birr) × Species Multiplier · Special creatures unlock area blasts & instant Birr vaults',
    closePaytableAria: 'Close paytable',
    bossName: 'Imperial Golden Dragon',
    bossPayoutDesc: '250x Shot Price + Instant Birr Vault Bonus',
    bossDetailDesc:
      'Capturing the 3D Golden Dragon triggers 10 seconds of 2x Overdrive Power plus an instant treasure payout directly to your Birr balance.',
    specialFeatures: {
      bomb: 'Area Bomb Blast',
      lightning: 'Chain Lightning',
      chest_bonus: 'Unlocks Bonus Choice',
      wheel_bonus: 'Unlocks Bonus Wheel',
    },
    tiers: {
      common: 'common species',
      uncommon: 'uncommon species',
      rare: 'rare species',
      special: 'special species',
      boss: 'boss species',
    },
    providers: {
      telebirr: { name: 'Telebirr', note: 'Send Birr via Telebirr app or *127#' },
      cbe_birr: { name: 'CBE Birr', note: 'Send Birr via CBE Birr app or *847#' },
      safaricom: { name: 'Safaricom (M-Pesa)', note: 'Send Birr via M-Pesa / Safaricom' },
    } as Record<EthiopianPaymentId, { name: string; note: string }>,
    speciesNames: {
      clownfish: 'Golden Clownfish',
      damselfish: 'Sapphire Damselfish',
      butterfly: 'Imperial Butterflyfish',
      puffer: 'Jade Pufferfish',
      lionfish: 'Crimson Lionfish',
      angler: 'Abyssal Lanternfish',
      sea_turtle: 'Emerald Sea Turtle',
      manta_ray: 'Imperial Manta Ray',
      hammerhead: 'Silver Hammerhead',
      bomb_crab: 'Blazing Bomb Crab',
      treasure_chest: 'Sunken Treasure Chest',
      lightning_eel: 'Storm Chain Eel',
      golden_toad: 'Golden Fortune Toad',
      golden_dragon: 'Imperial Golden Dragon',
    } as Record<FishSpeciesId, string>,

    // Cloud Trophies & Google Sync
    cloudTrophiesBtn: 'Cloud Trophies',
    cloudTrophiesTitle: 'Cloud Trophies & Leaderboard',
    cloudTrophiesSubtitle: 'Save big fish catches (20x+) & compete globally via Google Sync',
    closeCloudTrophiesAria: 'Close cloud trophies',
    signInWithGoogle: 'Sign In with Google',
    signingInGoogle: 'Signing in...',
    signedInGoogleLabel: 'Google Cloud Sync Active',
    googleSyncDesc:
      'Sign in with Google to back up your highest payout, Amharic/English preference, big fish catches (20x+), and rank on the global leaderboard.',
    personalStatsHighest: 'Highest Catch Win',
    personalStatsTotal: 'Big Catches (20x+)',
    tabPersonalCatches: 'My Big Catches',
    tabGlobalLeaderboard: 'Leaderboard',
    loadingCloudData: 'Syncing from cloud...',
    noCloudCatchesYet: 'No big catches recorded yet. Capture a 20x+ fish or Golden Dragon while signed in to save it here.',
    noLeaderboardYet: 'No verified leaderboard entries yet. Be the first to land a 20x+ trophy catch!',
    rankWord: 'Rank',
    catchesCountLabel: (count: number) => `${count} catches`,
    errGoogleSignIn: 'Google sign-in could not be completed. Allow popups or try again.',
    errCloudLoad: 'Unable to load cloud records right now.',
    googleVerifiedRequired: 'A verified Google email account is required for Cloud Trophies.',
  },
  am: {
    brandName: 'ALPHA TREASURE',
    brandTagline: '3D የዓሣ ጨዋታ',
    langNameEn: 'EN',
    langNameAm: 'አማ',
    langSwitchLabel: 'ቋንቋ ቀይር',

    // Mobile-only gate
    mobileOnlyTitle: 'ለሞባይል ስልኮች ብቻ',
    mobileOnlyDesc:
      'ALPHA TREASURE በሞባይል ስልኮች ላይ በቁመት ሙሉ ስክሪን ብቻ እንዲጫወት ተዘጋጅቷል። ለመግባት፣ መቀመጫ ለመያዝ እና ለመጫወት ይህን ሊንክ በአንድሮይድ ወይም አይፎን ስልክዎ ይክፈቱ።',
    mobileUrlLabel: 'የሞባይል ጨዋታ አድራሻ (URL)',
    copyLink: 'ሊንኩን ቅዳ',
    copied: 'ተቀድቷል',
    operatorControls: 'የኦፕሬተር መቆጣጠሪያ',

    // Header & Arena HUD
    signInRegister: 'ግባ / ተመዝገብ',
    signOut: 'ውጣ',
    birrUnit: 'ብር',
    seatWord: 'መቀመጫ',
    spectating: 'ተመልካች',
    signInToPlay: 'ለመጫወት ይግቡ',
    seatsBtn: 'መቀመጫ',
    exitBtn: 'ውጣ',
    unmuteAudio: 'ድምፅ ክፈት',
    muteAudio: 'ድምፅ ዝጋ',
    audioSettingsBtn: 'የድምፅ ቅንብር',
    audioSettingsTitle: 'የድምፅ ቅንብሮች',
    audioSettingsSubtitle: 'ለሙዚቃ፣ ለተኩስ እና ለሳንቲም ሽልማት ድምፅን በተናጠል ያስተካክሉ።',
    closeAudioSettingsAria: 'የድምፅ ቅንብር ዝጋ',
    masterAudioLabel: 'ዋና ድምፅ',
    audioEnabledState: 'በርቷል',
    audioMutedState: 'ተዘግቷል',
    audioMutedNotice: 'ዋናው ድምፅ ተዘግቷል። ለመስማት ከላይ ይክፈቱ።',
    bgMusicLabel: 'የጀርባ ሙዚቃ',
    bgMusicDesc: 'Best Gaming Music 2023 · EDM፣ Trap፣ Dubstep፣ House',
    weaponFireLabel: 'የመሣሪያ ተኩስ',
    weaponFireDesc: 'የመድፍ ተኩስ፣ የዓሣ ምት እና የዋጋ ማሻሻያ ድምፅ',
    coinWinsLabel: 'የሳንቲም ሽልማቶች',
    coinWinsDesc: 'የሳንቲም ፍንዳታ፣ ጃክፖት፣ መንኮራኩር እና የአለቃ ማስጠንቀቂያ',
    testSoundBtn: 'ሞክር',
    resetAudioDefaultsBtn: 'ወደ መጀመሪያው መልስ',
    doneBtn: 'ጨርስ',
    exitArenaAria: 'ከጨዋታው ውጣ',
    signInToClaimSeat: 'መቀመጫ ለመያዝ ይግቡ',
    pickSeatToFire: 'ለመተኮስ መቀመጫ ይምረጡ',
    decreaseBetAria: 'የተኩስ ዋጋ ቀንስ',
    increaseBetAria: 'የተኩስ ዋጋ ጨምር',
    autoOn: 'አውቶ በርቷል',
    auto: 'አውቶ',
    lock: 'ቆልፍ',
    unlock: 'ክፈት',
    cashBtn: 'ገንዘብ',

    // Canvas controls
    cannonAnalogAria: 'የመድፍ አቅጣጫ መቆጣጠሪያ',
    aimCannonAria: 'መድፍ አነጣጥር',
    fireCannonAria: 'መድፍ ተኩስ',
    moveCannon: 'መድፍ አንቀሳቅስ',
    doubleCannon: 'ድርብ መድፍ',
    fireLabel: 'ተኩስ',
    overdriveLabel: '2X ኃይል',
    holdToShoot: 'ለመተኮስ ይያዙ',
    seatUpper: 'መቀመጫ',
    insufficientBirrBanner: (needed: number, balance: number) =>
      `ለመተኮስ ${needed} ብር ያስፈልጋል (ቀሪ ሂሳብ፡ ${balance.toLocaleString()} ብር)።`,
    depositNowBtn: 'ብር አስገባ',
    connectingSeatMsg: 'ከጨዋታው ጠረጴዛ ጋር በመገናኘት መቀመጫ በመያዝ ላይ...',
    seatOccupiedErr: 'ይህ መቀመጫ በሌላ ተጫዋች ተይዟል።',
    dismissBtn: 'ዝጋ',

    // Seat Selection Window
    mobileOnlyBadge: '9:16 ቁመት ጨዋታ',
    openWord: 'ክፍት',
    holdWord: 'ትርፍ',
    seatHeaderTitle: 'መቀመጫ ይያዙ፣ የተኩስ ዋጋ ይምረጡ እና ይጫወቱ',
    seatHeaderSteps: '1. መቀመጫ ይምረጡ · 2. ጥንድ የተኩስ ዋጋ (2–100 ብር) ይምረጡ · 3. ጨዋታ ጀምር ይንኩ።',
    closeSeatWindowAria: 'የመቀመጫ ምርጫ ዝጋ',
    signedInAs: 'የገቡት በ',
    birrCashier: 'ገንዘብ አስገባ / አውጣ',
    playerAccountRequired: 'የተጫዋች መለያ ያስፈልጋል',
    playerAccountDesc: 'ገንዘብ ለማስገባት እና የመድፍ መቀመጫ ለመያዝ በስልክ ቁጥርዎ ይግቡ ወይም ይመዝገቡ።',
    step1Title: 'ደረጃ 1 · መቀመጫዎን ይምረጡ',
    pickASeat: 'መቀመጫ ይምረጡ',
    seatReady: (seatNum: number) => `መቀመጫ #${seatNum} ዝግጁ`,
    youTag: '(እርስዎ)',
    openSeat: 'ክፍት መቀመጫ',
    seatTaken: 'ተይዟል',
    takeSeat: 'መቀመጫ ያዝ',
    signInShort: 'ግባ',
    occupied: 'ተይዟል',
    step2Title: 'ደረጃ 2 · የተኩስ ዋጋ (ጥንድ፡ 2 – 100 ብር)',
    evenNumbersHint: 'ጥንድ ቁጥሮች ብቻ (+2 ብር · ዝቅተኛ 2፣ ከፍተኛ 100 ብር)',
    startPlay: 'ጨዋታ ጀምር',
    readyOnSeat: (seatNum: number, bet: number) => `መቀመጫ #${seatNum} ዝግጁ · ${bet} ብር / ተኩስ`,
    takeOpenSeatPrompt: 'ጨዋታ ለመጀመር ከላይ ክፍት መቀመጫ ይያዙ',
    signInSeatPrompt: 'ጨዋታ ለመጀመር ይግቡ እና መቀመጫ ይያዙ',
    fishGuide: 'የዓሣ መመሪያ',
    holdControls: 'የትርፍ መቆጣጠሪያ',
    watchWithoutSeat: 'ያለ መቀመጫ ተመልከት',
    sides: {
      bottom: 'ታች',
      top: 'ላይ',
      left: 'ግራ',
      right: 'ቀኝ',
      table: 'ጠረጴዛ',
    },

    // Auth Panel
    closeAuthAria: 'መግቢያ ዝጋ',
    authShowcaseTitle: 'ALPHA TREASURE 3D',
    authShowcaseDesc:
      'እስከ 10 ተጫዋቾች በአንድነት በሚጫወቱበት 3D የውቅያኖስ ጠረጴዛ፣ ሕይወት ያላቸው የባሕር ፍጥረታት፣ ፈጣን የወርቅ ዘንዶ ሽልማት እና ቀጥታ የኢትዮጵያ ብር ሂሳብ ይገናኙ።',
    multiplayerOceanArcade: 'የብዙ ተጫዋች 3D የዓሣ ጨዋታ',
    playerSignInTitle: 'የተጫዋች መግቢያ',
    registerAccountTitle: 'አዲስ መለያ ይመዝገቡ',
    signInSubtitle: 'የመድፍ መቀመጫ ለመያዝ እና በብር ሂሳብዎ ለመጫወት ይግቡ።',
    registerSubtitle: 'በስልክ ቁጥርዎ ይመዝገቡ፤ ከዚያም ለመጫወት በቴሌብር፣ CBE ብር ወይም ሳፋሪኮም ገንዘብ ያስገቡ።',
    signInTab: 'ግባ',
    registerTab: 'ተመዝገብ',
    phoneLabel: 'ስልክ ቁጥር (ለመግቢያ እና ገንዘብ ለማውጣት)',
    phonePlaceholder: '09xxxxxxxx ወይም 07xxxxxxxx',
    seatNameLabel: 'የመቀመጫ መጠሪያ ስም',
    seatNamePlaceholder: 'በመድፍዎ ላይ የሚታይ ስም (ለምሳሌ፡ አበበ)',
    passwordLabel: 'የይለፍ ቃል',
    passwordPlaceholder: 'ቢያንስ 6 ፊደላት ወይም ቁጥሮች',
    connecting: 'በመገናኘት ላይ...',
    enterTableBtn: 'ወደ ጨዋታ ጠረጴዛ ግባ',
    createAccountBtn: 'መለያ ፍጠር',
    authFailed: 'መግባት አልተሳካም።',
    serverUnreachable: 'ከሰርቨሩ ጋር መገናኘት አልተቻለም። እባክዎ እንደገና ይሞክሩ።',

    // Cashier Modal
    cashierTitle: 'የኢትዮጵያ ሂሳብ · ብር (ETB)',
    closeCashierAria: 'ካዝና ዝጋ',
    balanceWord: 'ቀሪ ሂሳብ',
    tabDeposit: 'ገንዘብ አስገባ',
    tabWithdraw: 'ገንዘብ አውጣ',
    tabLedger: 'ታሪክ',
    stepSelectMethod: '1. የክፍያ ዘዴ ይምረጡ እና ብር ይላኩ',
    transferInstruction: (birr: string, provider: string) =>
      `${birr} ብር በ${provider} ወደዚህ ቁጥር ይላኩ፡`,
    copyNumber: 'ቁጥር ቅዳ',
    stepDepositAmount: '2. የሚያስገቡት የብር መጠን (በአንድ ተኩስ ከ2–100 ብር)',
    customAmountLabel: 'ሌላ መጠን (ብር)',
    fundsToAdd: 'የሚጨመረው ገንዘብ',
    stepTransferProof: '3. የክፍያ ማረጋገጫ (ግዴታ)',
    transferProofDesc:
      'ብር ከላኩ በኋላ የSMS መለያ ቁጥሩን (Transaction ID) ያስገቡ ወይም የክፍያውን ስክሪንሾት ይላኩ።',
    transactionIdLabel: 'የክፍያ መለያ ቁጥር (Transaction ID)',
    transactionIdPlaceholder: 'ለምሳሌ፡ TXN94820183',
    screenshotLabel: 'የክፍያ መልዕክት ስክሪንሾት',
    uploadScreenshotBtn: 'ስክሪንሾት ይጫኑ',
    screenshotAttached: 'ስክሪንሾት ተያይዟል',
    removeScreenshotAria: 'ስክሪንሾት አስወግድ',
    submittingProof: 'በመላክ ላይ...',
    submitDepositBtn: (birr: string, provider: string) =>
      `የ${birr} ብር ክፍያ ላክ (${provider})`,
    selectPayoutMethod: 'የክፍያ መቀበያ ዘዴ ይምረጡ',
    withdrawBirrLabel: 'የሚያወጡት ብር (ቢያንስ 50 ብር)',
    maxBtn: 'ሁሉንም',
    registeredPhoneLabel: 'የተመዘገበ የስልክ ቁጥር',
    noPhoneRegistered: 'ስልክ ቁጥር አልተመዘገበም',
    accountVerified: 'መለያው ተረጋግጧል',
    withdrawPhoneNote: 'የወጪ ጥያቄው ወደ ኦፕሬተሩ ይላካል፤ ኦፕሬተሩ ሲያፀድቀው በተመዘገበው ስልክ ቁጥርዎ ብቻ ይከፈላል።',
    payoutAmountBirr: 'የተጠየቀ የወጪ መጠን (ብር)',
    minWithdrawRequired: 'ቢያንስ 50 ብር ያስፈልጋል',
    enterRangeBirr: (maxStr: string) => `ከ50 እስከ ${maxStr} ብር ያስገቡ`,
    submittingPayout: 'ጥያቄ በመላክ ላይ...',
    withdrawBirrBtn: (birr: string) => `${birr} ብር የወጪ ጥያቄ ላክ`,
    loadingLedger: 'የካዝና ታሪክ በመጫን ላይ...',
    noTransactions: 'እስካሁን የተመዘገበ ገቢ ወይም ወጪ የለም።',
    colType: 'ዓይነት',
    colProviderRef: 'አገልግሎት እና መለያ',
    colAmount: 'መጠን',
    colStatus: 'ሁኔታ',
    txIdPrefix: 'መለያ፡',
    txToPrefix: 'ወደ፡',
    txTypes: {
      deposit: 'ገቢ',
      withdraw: 'ወጪ',
    },
    txStatuses: {
      pending: 'በመጠባበቅ ላይ',
      completed: 'ተጠናቋል',
      rejected: 'ውድቅ ተደርጓል',
    },
    errInvalidImage: 'እባክዎ የPNG፣ JPG ወይም WebP ስክሪንሾት ምስል ይምረጡ።',
    errImageSize: 'የስክሪንሾቱ መጠን ከ1.5 MB መብለጥ የለበትም።',
    errProofRequired: 'እባክዎ የክፍያ መለያ ቁጥር (Transaction ID) ያስገቡ ወይም ስክሪንሾት ይጫኑ።',
    errDepositFailed: 'ገቢ ማስገባት አልተሳካም።',
    errDepositAmount: 'የሚያስገቡት መጠን ከ10 እስከ 100,000 ብር መሆን አለበት።',
    errDepositNetwork: 'የክፍያ ማረጋገጫውን መላክ አልተቻለም።',
    okDepositSubmitted: (birr: string, provider: string) =>
      `${birr} ብር በ${provider} ለማረጋገጫ ተልኳል። እንደተረጋገጠ ወዲያው ወደ ሂሳብዎ ይጨምራል።`,
    errWithdrawFailed: 'ገንዘብ ማውጣት አልተሳካም።',
    errWithdrawNetwork: 'ወጪውን ማጠናቀቅ አልተቻለም።',
    okWithdrawDone: (birr: string, provider: string, phone: string) =>
      `የ${birr} ብር የወጪ ጥያቄ በ${provider} (${phone}) ተልኳል። ኦፕሬተሩ አረጋግጦ ክፍያውን ይልክልዎታል።`,

    // Operator Modal
    operatorModalTitle: 'የኦፕሬተር ሆልድ፣ ገቢ እና የወጪ ክፍያ መቆጣጠሪያ',
    operatorModalSubtitle: 'የሆልድ መቶኛ (20%–100%)፣ መቀመጫዎች፣ የገቢ ማረጋገጫ እና የወጪ ክፍያዎች',
    closeOperatorAria: 'የኦፕሬተር መቆጣጠሪያ ዝጋ',
    tabHoldSeatsShort: 'ሆልድ እና መቀመጫ',
    tabHoldSeatsLong: 'ሆልድ እና ጠረጴዛ',
    tabDepositsShort: (count: number) => `ገቢዎች (${count})`,
    tabDepositsLong: (count: number) => `ገቢዎች (${count} በመጠባበቅ ላይ)`,
    tabWithdrawalsShort: (count: number) => `ወጪዎች (${count})`,
    tabWithdrawalsLong: (count: number) => `የወጪ ጥያቄ (${count} በመጠባበቅ ላይ)`,
    claimPasscodePrompt:
      'የመጀመሪያ ማዋቀር፡ የሆልድ መቶኛ፣ መቀመጫዎች፣ ገቢዎች እና የወጪ ክፍያዎችን ለመቆጣጠር የኦፕሬተር የይለፍ ቃል (ቢያንስ 6 ፊደላት) ያዘጋጁ።',
    envPasscodePrompt: 'የኦፕሬተር መቆጣጠሪያን ለመክፈት የተዘጋጀውን OPERATOR_PASSCODE ያስገቡ።',
    enterPasscodePrompt: 'የትርፍ፣ የገቢ እና የወጪ ክፍያ መቆጣጠሪያዎችን ለመክፈት የኦፕሬተር የይለፍ ቃል ያስገቡ።',
    claimNewPasscodeLabel: 'አዲስ የኦፕሬተር የይለፍ ቃል ያዘጋጁ',
    operatorPasscodeLabel: 'የኦፕሬተር የይለፍ ቃል',
    passcodePlaceholder: 'የይለፍ ቃል ያስገቡ',
    verifying: 'በማረጋገጥ ላይ...',
    claimPasscodeBtn: 'የኦፕሬተር የይለፍ ቃል አዘጋጅ እና ክፈት',
    unlockOperatorBtn: 'የኦፕሬተር ፓነል ክፈት',
    playingNow: 'አሁን የሚጫወቱ',
    playingNowSub: (online: number, cap: number) => `${online} መስመር ላይ · ${cap} መቀመጫ`,
    registeredPlayers: 'የተመዘገቡ ተጫዋቾች',
    registeredPlayersSub: 'ጠቅላላ የተጫዋች መለያዎች',
    totalWagered: 'ጠቅላላ ውርርድ',
    totalPaidOut: 'ጠቅላላ ክፍያ',
    netHouseProfit: 'የተጣራ የቤት ትርፍ',
    actualHold: 'ትክክለኛ ሆልድ',
    holdControlTitle: 'ተስተካካይ የሆልድ መቶኛ (የትርፍ መቆጣጠሪያ)',
    holdControlDesc: 'የቤት ሆልድ ግብ፡ ከ20% (ለተጫዋች ክፍት) እስከ 100% (ከፍተኛ የትርፍ መቆለፊያ)',
    holdPctLabel: (pct: number) => `${pct}% ሆልድ`,
    playerRtpLabel: (rtp: number) => `${rtp}% የተጫዋች ምላሽ`,
    holdPresets: {
      20: '20% · ለጋስ',
      35: '35% · መደበኛ',
      50: '50% · ሚዛናዊ',
      75: '75% · ጥብቅ',
      100: '100% · ከፍተኛ',
    } as Record<number, string>,
    seatCapacityTitle: 'የብዙ ተጫዋች መቀመጫ ብዛት',
    seatedRatio: (active: number, cap: number) => `${active} / ${cap} ተይዟል`,
    playersCount: (cap: number) => `${cap} ተጫዋቾች`,
    editionCardTitle: 'ALPHA TREASURE · 3D እትም',
    editionCardDesc: 'የወርቅ ዘንዶ ንጉሥ (250x አለቃ) · ፈጣን የውስጥ ቦነስ ካዝናዎች',
    activeBadge: 'ንቁ',
    closeBtn: 'ዝጋ',
    applying: 'በማዘመን ላይ...',
    applySettingsBtn: 'የጠረጴዛ ቅንብር አዘምን',
    noPendingDeposits: 'እስካሁን የቴሌብር፣ የCBE ብር ወይም የሳፋሪኮም ገቢ አልተላከም።',
    playerWord: 'ተጫዋች',
    viewScreenshotTitle: 'የክፍያ ስክሪንሾት ይመልከቱ',
    approveBtn: 'አፅድቅ',
    rejectBtn: 'ውድቅ አድርግ',
    errAuthFailed: 'ማረጋገጥ አልተሳካም።',
    errOpService: 'የኦፕሬተር አገልግሎትን ማግኘት አልተቻለም።',
    errUpdateSettings: 'የጠረጴዛ ቅንብሩን ማዘመን አልተቻለም።',
    errNetworkSave: 'ቅንብሩን ሲያስቀምጥ የኔትወርክ ስህተት ተፈጥሯል።',
    toastConfigUpdated: 'የጠረጴዛው ቅንብር ለሁሉም ተጫዋቾች ወዲያው ተዘምኗል።',
    errReviewDeposit: 'ገቢውን መገምገም አልተቻለም።',
    errNetworkReview: 'ገቢውን ሲገመግም የኔትወርክ ስህተት ተፈጥሯል።',
    toastApproved: 'ገቢው ፀድቆ ወደ ተጫዋቹ ሂሳብ ተጨምሯል።',
    toastRejected: 'ገቢው ውድቅ ተደርጓል።',
    noPendingWithdrawals: 'እስካሁን የተላከ የወጪ ጥያቄ የለም።',
    withdrawPhoneLabel: 'የተጫዋቹ ስልክ፡',
    withdrawAmountLabel: 'የሚከፈለው መጠን፡',
    copyPhone: 'ስልክ ቅዳ',
    acceptPayBtn: 'ተቀበል እና ክፈል',
    rejectRefundBtn: 'ውድቅ አድርግ እና መልስ',
    errReviewWithdraw: 'የወጪ ጥያቄውን ማስተናገድ አልተቻለም።',
    errNetworkWithdrawReview: 'የወጪ ጥያቄውን ሲያስተናግድ የኔትወርክ ስህተት ተፈጥሯል።',
    toastWithdrawPaid: 'የወጪ ጥያቄው ተቀባይነት አግኝቶ እንደተከፈለ ተመዝግቧል።',
    toastWithdrawRejected: 'የወጪ ጥያቄው ውድቅ ተደርጎ ብሩ ወደ ተጫዋቹ ሂሳብ ተመልሷል።',
    refreshBtn: 'አድስ',
    errOperatorExpired: 'የኦፕሬተር ክፍለ-ጊዜ አልቋል። እባክዎ የይለፍ ቃልዎን እንደገና ያስገቡ።',

    // Paytable Modal
    paytableTitle: 'የዓሣ መመሪያ እና የንጉሥ ሽልማት ሠንጠረዥ',
    paytableSubtitle:
      'ሽልማት = የተኩስ ዋጋ (2–100 ብር) × የዓሣው ብዜት · ልዩ ፍጥረታት የቦምብ ፍንዳታ እና ፈጣን የብር ሽልማት ይከፍታሉ',
    closePaytableAria: 'መመሪያ ዝጋ',
    bossName: 'የወርቅ ዘንዶ ንጉሥ (Imperial Dragon)',
    bossPayoutDesc: '250x የተኩስ ዋጋ + ፈጣን የወርቅ ካዝና ሽልማት',
    bossDetailDesc:
      '3D የወርቅ ዘንዶን መያዝ ለ10 ሰከንድ 2x ኃይለኛ ተኩስ እና ወዲያውኑ ወደ ሂሳብዎ የሚገባ የወርቅ ካዝና ሽልማት ያስገኛል።',
    specialFeatures: {
      bomb: 'የአካባቢ ቦምብ ፍንዳታ',
      lightning: 'ሰንሰለታማ መብረቅ',
      chest_bonus: 'የቦነስ ምርጫ ይከፍታል',
      wheel_bonus: 'የዕድል መንኮራኩር ይከፍታል',
    },
    tiers: {
      common: 'መደበኛ ዓሣ',
      uncommon: 'መካከለኛ ዓሣ',
      rare: 'ብርቅዬ ዓሣ',
      special: 'ልዩ ፍጥረት',
      boss: 'ንጉሥ አለቃ',
    },
    providers: {
      telebirr: { name: 'ቴሌብር (Telebirr)', note: 'በቴሌብር አፕ ወይም *127# ይላኩ' },
      cbe_birr: { name: 'CBE ብር', note: 'በCBE ብር አፕ ወይም *847# ይላኩ' },
      safaricom: { name: 'ሳፋሪኮም (M-Pesa)', note: 'በM-Pesa / ሳፋሪኮም ይላኩ' },
    } as Record<EthiopianPaymentId, { name: string; note: string }>,
    speciesNames: {
      clownfish: 'የወርቅ ክላውንፊሽ',
      damselfish: 'ሰማያዊ ዳምሰልፊሽ',
      butterfly: 'የንጉሥ ቢራቢሮ ዓሣ',
      puffer: 'አረንጓዴ ፓፈርፊሽ',
      lionfish: 'ቀይ አንበሳ ዓሣ',
      angler: 'ጥልቅ ባሕር አንግለር',
      sea_turtle: 'አረንጓዴ የባሕር ኤሊ',
      manta_ray: 'ግዙፍ ማንታ ሬይ',
      hammerhead: 'ብር መዶሻ ሻርክ',
      bomb_crab: 'ተቀጣጣይ ቦምብ ሸርጣን',
      treasure_chest: 'የሰመጠ የወርቅ ሳጥን',
      lightning_eel: 'የመብረቅ ኢል ዓሣ',
      golden_toad: 'የወርቅ ዕድል እንቁራሪት',
      golden_dragon: 'የወርቅ ዘንዶ ንጉሥ',
    } as Record<FishSpeciesId, string>,

    // Cloud Trophies & Google Sync
    cloudTrophiesBtn: 'የክላውድ ሽልማቶች',
    cloudTrophiesTitle: 'የክላውድ ሽልማቶች እና የመሪዎች ሰንጠረዥ',
    cloudTrophiesSubtitle: 'ትላልቅ ዓሣዎችን (20x+) ያስቀምጡ እና በGoogle Sync ይወዳደሩ',
    closeCloudTrophiesAria: 'የክላውድ ሽልማቶችን ዝጋ',
    signInWithGoogle: 'በGoogle ይግቡ',
    signingInGoogle: 'በመግባት ላይ...',
    signedInGoogleLabel: 'Google ክላውድ ማመሳሰል ንቁ ነው',
    googleSyncDesc:
      'ከፍተኛ አሸናፊነትዎን፣ የአማርኛ/እንግሊዝኛ ምርጫዎን፣ ትላልቅ የዓሣ አደኖችን (20x+) ለማስቀመጥ እና በዓለም አቀፍ ሰንጠረዥ ለመወዳደር በGoogle ይግቡ።',
    personalStatsHighest: 'ከፍተኛ ነጠላ ሽልማት',
    personalStatsTotal: 'ትላልቅ አደኖች (20x+)',
    tabPersonalCatches: 'የእኔ አደኖች',
    tabGlobalLeaderboard: 'የመሪዎች ሰንጠረዥ',
    loadingCloudData: 'ከክላውድ በማምጣት ላይ...',
    noCloudCatchesYet: 'እስካሁን የተመዘገበ ትልቅ አደን የለም። በGoogle ገብተው 20x+ ዓሣ ወይም የወርቅ ዘንዶ ሲይዙ እዚህ ይቀመጣል።',
    noLeaderboardYet: 'እስካሁን የተረጋገጠ የመሪዎች ሰንጠረዥ የለም። የመጀመሪያው 20x+ አሸናፊ ይሁኑ!',
    rankWord: 'ደረጃ',
    catchesCountLabel: (count: number) => `${count} አደኖች`,
    errGoogleSignIn: 'በGoogle መግባት አልተሳካም። እባክዎ ፖፕ-አፕ ይፍቀዱ ወይም እንደገና ይሞክሩ።',
    errCloudLoad: 'የክላውድ መረጃዎችን አሁን መጫን አልተቻለም።',
    googleVerifiedRequired: 'ለክላውድ ሽልማቶች የተረጋገጠ የGoogle ኢሜይል መለያ ያስፈልጋል።',
  },
} as const;

export type TranslationDict = (typeof TRANSLATIONS)['en'] | (typeof TRANSLATIONS)['am'];

interface LanguageContextValue {
  lang: AppLang;
  setLang: (lang: AppLang) => void;
  toggleLang: () => void;
  t: TranslationDict;
}

const LanguageContext = createContext<LanguageContextValue>({
  lang: 'en',
  setLang: () => {},
  toggleLang: () => {},
  t: TRANSLATIONS.en,
});

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<AppLang>(() => readStoredLang());

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // ignore storage failure
    }
  }, [lang]);

  const setLang = useCallback((next: AppLang) => {
    setLangState(next);
  }, []);

  const toggleLang = useCallback(() => {
    setLangState((prev) => (prev === 'en' ? 'am' : 'en'));
  }, []);

  return (
    <LanguageContext.Provider
      value={{
        lang,
        setLang,
        toggleLang,
        t: TRANSLATIONS[lang],
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}

export function LanguageToggle({ compact = false }: { compact?: boolean }) {
  const { lang, setLang, t } = useLanguage();
  return (
    <div
      role="group"
      aria-label={t.langSwitchLabel}
      className="inline-flex items-center rounded-lg border border-amber-500/40 bg-[#050c18] p-0.5 shrink-0"
    >
      <button
        type="button"
        onClick={() => setLang('en')}
        className={`rounded-md font-bold transition-colors whitespace-nowrap ${
          compact ? 'px-2 min-h-[32px] text-[11px]' : 'px-2.5 min-h-[34px] text-xs'
        } ${
          lang === 'en'
            ? 'bg-amber-500 text-slate-950'
            : 'text-slate-300 hover:text-white'
        }`}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => setLang('am')}
        className={`rounded-md font-bold transition-colors whitespace-nowrap ${
          compact ? 'px-2 min-h-[32px] text-[11px]' : 'px-2.5 min-h-[34px] text-xs'
        } ${
          lang === 'am'
            ? 'bg-amber-500 text-slate-950'
            : 'text-slate-300 hover:text-white'
        }`}
      >
        አማ
      </button>
    </div>
  );
}
