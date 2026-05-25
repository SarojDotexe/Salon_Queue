export default function HomePage() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center bg-gray-50 p-6">
      <h1 className="text-4xl font-bold mb-4">
        Smart Queue
      </h1>

      <p className="text-gray-600 text-center max-w-md">
        QR-based salon queue management system for modern barber shops and salons.
      </p>

      <button className="mt-6 px-6 py-3 rounded-lg bg-black text-white">
        Join Queue
      </button>
    </main>
  );
}