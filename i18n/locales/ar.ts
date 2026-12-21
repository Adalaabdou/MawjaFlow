import type { Translation } from './en';

const ar: Translation = {
  app: {
    name: 'موجافلو',
    tagline: 'إدارة المخزون عبر NFC للمشاريع الصغيرة',
  },
  home: {
    phaseTitle: 'المرحلة 0 — الهيكل الأساسي',
    phaseBody: 'التطبيق يعمل، وهيكل المجلدات جاهز، وi18n مفعّل. لا توجد ميزات عمل بعد.',
    openNfcCheck: 'التحقق من دعم NFC',
  },
  nfc: {
    title: 'دعم NFC',
    subtitle: 'يقرأ مدى دعم NFC في هذا الجهاز.',
    checking: 'جارٍ التحقق من NFC…',
    supported: 'NFC مدعوم ومُفعّل',
    unsupported: 'لا يوجد عتاد NFC في هذا الجهاز',
    disabled: 'تم العثور على عتاد NFC لكن NFC مُعطّل',
    error: 'تعذّر قراءة حالة NFC',
    checkAgain: 'إعادة الفحص',
    androidNote: 'على أندرويد، فعّل NFC من الإعدادات السريعة إذا كان مُعطّلاً.',
    iosNote: 'على آيفون، يعمل NFC في الخلفية؛ أما كتابة الملصق فتحتاج جلسة نشطة.',
    devBuildNote: 'react-native-nfc-manager كود أصلي: استخدم development build؛ Expo Go لن يعمل.',
    tagPayloadTitle: 'محتوى الملصق',
    tagPayloadBody: 'يُكتب على الملصق معرّف قصير فقط. وتبقى كل بيانات المنتجات في قاعدة البيانات.',
  },
  env: {
    title: 'البيئة',
    configured: 'تم إعداد Supabase',
    missing: 'لم يتم إعداد Supabase بعد',
    missingKeys: 'مفاتيح ناقصة: {{keys}}',
    hint: 'انسخ .env.example إلى .env ثم أعد تشغيل خادم التطوير.',
  },
  language: {
    label: 'اللغة',
  },
  common: {
    retry: 'إعادة المحاولة',
    ok: 'حسناً',
  },
};

export default ar;
