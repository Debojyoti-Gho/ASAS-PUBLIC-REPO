export const getPlacePredictions = async (input) => {
  try {
    const response = await fetch(
      `https://maps.googleapis.com/maps/api/place/autocomplete/json?input=${encodeURIComponent(input)}&key=YOUR_GOOGLE_MAPS_API_KEY`
    );
    const data = await response.json();
    if (data.status === 'OK') {
      return data.predictions.map((prediction) => ({
        description: prediction.description,
        placeId: prediction.place_id,
      }));
    } else {
      console.error('Error fetching place predictions:', data.status);
      return [];
    }
  } catch (error) {
    console.error('Error fetching place predictions:', error);
    return [];
  }
};
