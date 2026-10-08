import React from 'react';
import { LibraryInfo } from './types';

interface LibraryDetailInfoProps {
  library: LibraryInfo | null;
  onBack: () => void;
  onBookSeat: () => void;
}

export default function LibraryDetailInfo({ library, onBack, onBookSeat }: LibraryDetailInfoProps) {
  return (
    <div className="max-w-xl mx-auto bg-white min-h-screen shadow-sm relative">
      {/* TOP BAR */}
      <div className="flex items-center justify-between p-4 bg-white border-b border-gray-100 sticky top-0 z-10">
        <button onClick={onBack} className="p-2 -ml-2 rounded-full hover:bg-gray-100">
          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
            <path fillRule="evenodd" d="M9.707 16.707a1 1 0 01-1.414 0l-6-6a1 1 0 010-1.414l6-6a1 1 0 011.414 1.414L5.414 9H17a1 1 0 110 2H5.414l4.293 4.293a1 1 0 010 1.414z" clipRule="evenodd" />
          </svg>
        </button>
        <span className="text-sm font-medium text-gray-500 tracking-wide">Library photo 1 / 4</span>
        <div className="w-9" />
      </div>

      <div className="p-5">
        <h1 className="text-3xl font-bold text-gray-900 mb-1">{library?.name || 'Pragati Study Point'}</h1>
        <p className="text-sm text-gray-500 mb-5">
          {library?.locality || 'Bhawarkua'}, {library?.city || 'Indore'} - 1.2 km - 4.6 (38 reviews)
        </p>
        
        <div className="flex gap-2 mb-5">
          <span className="px-3 py-1 bg-gray-100 rounded-full text-xs font-medium border border-gray-200">UPSC</span>
          <span className="px-3 py-1 bg-gray-100 rounded-full text-xs font-medium border border-gray-200">MPPSC</span>
          <span className="px-3 py-1 bg-gray-100 rounded-full text-xs font-medium border border-gray-200">SSC</span>
        </div>

        <div className="flex flex-wrap gap-4 text-sm text-gray-600 mb-8 border-b border-gray-100 pb-8">
          <span className="flex items-center gap-1.5"><span className="text-lg">❄️</span> AC</span>
          <span className="flex items-center gap-1.5"><span className="text-lg">📶</span> Wi-Fi</span>
          <span className="flex items-center gap-1.5"><span className="text-lg">🔌</span> Sockets</span>
          <span className="flex items-center gap-1.5"><span className="text-lg">👩</span> Girls room</span>
          <span className="flex items-center gap-1.5"><span className="text-lg">🔒</span> Lockers</span>
        </div>

        <h2 className="text-lg font-bold mb-4">Shifts and prices</h2>
        <div className="overflow-x-auto mb-5">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="text-gray-400 border-b border-gray-200">
                <th className="py-3 font-medium">Shift</th>
                <th className="py-3 font-medium">Time</th>
                <th className="py-3 font-medium">Month</th>
                <th className="py-3 font-medium">Day</th>
                <th className="py-3 font-medium">Free</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-gray-50">
                <td className="py-3.5 text-gray-800">Morning</td>
                <td className="text-gray-500">6-12</td>
                <td className="font-semibold">₹800</td>
                <td className="text-gray-500">₹60</td>
                <td className="font-medium text-gray-700">14</td>
              </tr>
              <tr className="border-b border-gray-50">
                <td className="py-3.5 text-gray-800">Evening</td>
                <td className="text-gray-500">12-6</td>
                <td className="font-semibold">₹800</td>
                <td className="text-gray-500">₹60</td>
                <td className="font-medium text-gray-700">6</td>
              </tr>
              <tr className="border-b border-gray-50">
                <td className="py-3.5 text-gray-800">Full day</td>
                <td className="text-gray-500">6-10</td>
                <td className="font-semibold">₹1,400</td>
                <td className="text-gray-500">₹100</td>
                <td className="font-medium text-gray-700">3</td>
              </tr>
              <tr>
                <td className="py-3.5 text-gray-800">Night</td>
                <td className="text-gray-500">10-6</td>
                <td className="font-semibold">₹900</td>
                <td className="text-gray-500">-</td>
                <td className="font-medium text-gray-700">11</td>
              </tr>
            </tbody>
          </table>
        </div>
        
        <p className="text-sm text-gray-500 mb-10 pb-8 border-b border-gray-100">
          Hourly ₹25 • AC seat +₹200/month • Locker ₹100/month • Admission ₹300 one time
        </p>

        <div className="flex justify-between items-center mb-4">
          <h2 className="text-lg font-bold">Reviews</h2>
          <span className="text-sm font-semibold underline cursor-pointer hover:text-gray-700">4.1/38</span>
        </div>
        <p className="text-sm text-gray-600 mb-20 italic">
          "Quiet even in exam season. Night shift staff are...
        </p>
      </div>

      <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 p-4 pb-safe z-50">
        <div className="max-w-xl mx-auto flex items-center justify-between">
          <div>
            <div className="font-bold text-xl">₹800 <span className="text-sm text-gray-500 font-normal">/ month</span></div>
            <div className="text-xs text-gray-500 mt-0.5">Pay at library</div>
          </div>
          <button 
            onClick={onBookSeat} 
            className="bg-[#ffdb4d] hover:bg-[#e6c545] text-black font-semibold rounded-lg px-8 py-3.5 transition-colors shadow-sm"
          >
            Book a seat
          </button>
        </div>
      </div>
    </div>
  );
}
