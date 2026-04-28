import React, { useState, useEffect } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMapEvents, useMap } from 'react-leaflet';
import { LatLng } from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Search, MapPin, Loader2 } from 'lucide-react';

// Fix for default markers in react-leaflet
import L from 'leaflet';
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

const LocationPicker = ({ onLocationSelect, initialLocation = null }) => {
  const [position, setPosition] = useState(initialLocation || [28.6139, 77.2090]); // Default to Delhi
  const [userLocation, setUserLocation] = useState(null);
  const [isLocating, setIsLocating] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);

  // Debounced search for suggestions
  useEffect(() => {
    const delayDebounceFn = setTimeout(async () => {
      if (searchQuery.length > 2) {
        try {
          const response = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(searchQuery)}&limit=5`);
          const data = await response.json();
          setSuggestions(data);
          setShowSuggestions(true);
        } catch (error) {
          console.error('Error fetching suggestions:', error);
        }
      } else {
        setSuggestions([]);
        setShowSuggestions(false);
      }
    }, 500); // 500ms debounce

    return () => clearTimeout(delayDebounceFn);
  }, [searchQuery]);

  // Handle clicking outside suggestions
  useEffect(() => {
    const handleClickOutside = () => setShowSuggestions(false);
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, []);

  const handleSuggestionClick = (suggestion) => {
    const { lat, lon, display_name } = suggestion;
    const preciseLat = parseFloat(lat);
    const preciseLng = parseFloat(lon);
    const newPos = [preciseLat, preciseLng];
    
    setPosition(newPos);
    setSearchQuery(display_name);
    onLocationSelect({ lat: preciseLat, lng: preciseLng });
    setShowSuggestions(false);
  };

  // Component to handle map clicks and centering
  const LocationMarker = () => {
    const map = useMap();
    
    useMapEvents({
      click(e) {
        const { lat, lng } = e.latlng;
        // Round to 9 decimal places for high precision
        const preciseLat = Math.round(lat * 1000000000) / 1000000000;
        const preciseLng = Math.round(lng * 1000000000) / 1000000000;
        setPosition([preciseLat, preciseLng]);
        onLocationSelect({ lat: preciseLat, lng: preciseLng });
      },
    });

    // Effect to center map when position changes (from search or current location)
    useEffect(() => {
      if (position) {
        map.setView(position, map.getZoom());
      }
    }, [position, map]);

    return position === null ? null : (
      <Marker position={position}>
        <Popup>
          Selected Location<br />
          Lat: {position[0].toFixed(9)}<br />
          Lng: {position[1].toFixed(9)}
        </Popup>
      </Marker>
    );
  };

  const handleSearch = async (e) => {
    if (e) e.preventDefault();
    if (!searchQuery.trim()) return;

    setIsSearching(true);
    try {
      const response = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(searchQuery)}`);
      const data = await response.json();

      if (data && data.length > 0) {
        const { lat, lon } = data[0];
        const preciseLat = parseFloat(lat);
        const preciseLng = parseFloat(lon);
        const newPos = [preciseLat, preciseLng];
        
        setPosition(newPos);
        onLocationSelect({ lat: preciseLat, lng: preciseLng });
      } else {
        alert('Location not found. Please try a more specific search.');
      }
    } catch (error) {
      console.error('Search error:', error);
      alert('Failed to search location. Please try again.');
    } finally {
      setIsSearching(false);
    }
  };

  const getCurrentLocation = () => {
    setIsLocating(true);
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const { latitude, longitude } = position.coords;
          const preciseLat = Math.round(latitude * 1000000000) / 1000000000;
          const preciseLng = Math.round(longitude * 1000000000) / 1000000000;
          const newPos = [preciseLat, preciseLng];
          setPosition(newPos);
          setUserLocation(newPos);
          onLocationSelect({ lat: preciseLat, lng: preciseLng });
          setIsLocating(false);
        },
        (error) => {
          console.error('Error getting location:', error);
          alert('Unable to get your current location. Please click on the map to select a location.');
          setIsLocating(false);
        },
        {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 300000
        }
      );
    } else {
      alert('Geolocation is not supported by this browser.');
      setIsLocating(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Search Bar */}
      <form onSubmit={handleSearch} className="relative flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
        <div className="relative flex-1">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
            <Search className="h-4 w-4 text-gray-400" />
          </div>
          <input
            type="text"
            className="block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-lg leading-5 bg-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm transition-all"
            placeholder="Search for a location (e.g., college name, city)..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onFocus={() => searchQuery.length > 2 && setShowSuggestions(true)}
          />

          {/* Suggestions Dropdown */}
          {showSuggestions && suggestions.length > 0 && (
            <div className="absolute z-[1000] mt-1 w-full bg-white shadow-lg max-h-60 rounded-md py-1 text-base ring-1 ring-black ring-opacity-5 overflow-auto focus:outline-none sm:text-sm border border-gray-200">
              {suggestions.map((suggestion, index) => (
                <div
                  key={index}
                  className="cursor-pointer select-none relative py-2 pl-3 pr-9 hover:bg-indigo-50 text-gray-900 transition-colors border-b last:border-0 border-gray-50"
                  onClick={() => handleSuggestionClick(suggestion)}
                >
                  <div className="flex items-center">
                    <MapPin className="h-4 w-4 text-gray-400 mr-2 flex-shrink-0" />
                    <span className="block truncate">{suggestion.display_name}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        <button
          type="submit"
          disabled={isSearching || !searchQuery.trim()}
          className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors flex items-center gap-2 ${
            isSearching || !searchQuery.trim()
              ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
              : 'bg-indigo-600 text-white hover:bg-indigo-700'
          }`}
        >
          {isSearching ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Search'}
        </button>
      </form>

      <div className="flex items-center justify-between">
        <div className="text-sm text-gray-600">
          <p className="flex items-center gap-1 font-medium text-gray-900">
            <MapPin className="w-4 h-4 text-indigo-600" />
            Selected Location
          </p>
          <p className="text-xs mt-1 bg-indigo-50 text-indigo-700 px-2 py-1 rounded inline-block">
            Lat {position[0].toFixed(9)}, Lng {position[1].toFixed(9)}
          </p>
        </div>
        <button
          onClick={getCurrentLocation}
          disabled={isLocating}
          className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors flex items-center gap-2 ${
            isLocating
              ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
              : 'bg-indigo-50 text-indigo-600 hover:bg-indigo-100 border border-indigo-200'
          }`}
        >
          {isLocating ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Use Current Location'}
        </button>
      </div>

      <div className="h-96 w-full border border-gray-300 rounded-xl overflow-hidden shadow-sm">
        <MapContainer
          center={position}
          zoom={13}
          style={{ height: '100%', width: '100%' }}
        >
          <TileLayer
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          />
          <LocationMarker />
        </MapContainer>
      </div>

      <div className="text-xs text-gray-500 bg-gray-50 p-4 rounded-xl border border-gray-200">
        <p className="flex items-center gap-2 mb-1">
          <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full"></span>
          <strong>Precision:</strong> Coordinates are stored with 9 decimal places for maximum accuracy (~1cm precision)
        </p>
        <p className="flex items-center gap-2">
          <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full"></span>
          <strong>Usage:</strong> Search for your college, click on the map, or use your current location to set the attendance perimeter
        </p>
      </div>
    </div>
  );
};

export default LocationPicker;