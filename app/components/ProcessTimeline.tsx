import Link from "next/link";

const steps = [
  {
    title: "تحلیل نیازمندی‌ها",
    description: "اهداف کسب‌وکار، مخاطبان، امکانات موردنیاز و محدودهٔ پروژه را با هم مشخص می‌کنیم.",
  },
  {
    title: "طراحی راهکار",
    description: "معماری و فناوری متناسب با پروژه را انتخاب می‌کنیم و ساختار صفحات و مراحل اجرا را می‌چینیم.",
  },
  {
    title: "توسعه و پیاده‌سازی",
    description: "رابط کاربری واکنش‌گرا را می‌سازیم، به API یا سامانهٔ محتوا متصل می‌کنیم و در طول اجرا بازبینی می‌کنیم.",
  },
  {
    title: "تحویل و پشتیبانی",
    description: "پس از تست و بهینه‌سازی، پروژه را مستقر می‌کنیم و برای پشتیبانی و توسعهٔ بعدی همراه می‌مانیم.",
  },
];

export default function ProcessTimeline() {
  return (
    <section id="process" className="bg-gray-900 py-24 sm:py-32">
      <div className="mx-auto max-w-4xl px-6">
        <div className="text-center mb-16">
          <h2 className="text-xl font-semibold text-white">
            فرآیند همکاری
          </h2>

          <h3 className="mt-2 text-3xl font-bold text-white">
            مسیر اجرای پروژه
          </h3>
        </div>

        <div className="space-y-10">
          {steps.map((step, index) => (
            <div key={step.title} className="relative flex gap-6">
              {/* خط عمودی */}
              {index !== steps.length - 1 && (
                <div className="absolute right-5 top-12 h-full w-px bg-gray-200" />
              )}

              {/* دایره شماره */}
              <div className="relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white font-bold">
                {index + 1}
              </div>

              {/* محتوا */}
              <div className="pb-8">
                <h4 className="text-lg font-semibold text-white">
                  {step.title}
                </h4>

                <p className="mt-2 text-gray-300">
                  {step.description}
                </p>
              </div>
            </div>
          ))}
        </div>
        <img
                src="/assets/processwebsitedesignbyseyedahmad2.png"
                alt="فرآیند اجرای پروژه"
                className="w-full h-auto"
              />
        <div className="mt-8 text-center">
          <Link
            href="/مشاوره-طراحی-سایت/#order-form"
            className="inline-flex rounded-md bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-500"
          >
            گفتگو دربارهٔ پروژه
          </Link>
        </div>
      </div>
    </section>
  );
}