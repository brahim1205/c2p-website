type Row = Record<string, unknown>;

const key = (value: unknown) => String(value ?? '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .trim()
  .toLowerCase();

/** Fills each service with its real number of bookings and average rating. */
export function withServiceStats(services: Row[], bookings: Row[], reviews: Row[]) {
  return services.map((service) => {
    const title = key(service.title);
    const matching = bookings.filter((row) => key(row.service) === title && !['declined', 'cancelled'].includes(String(row.status)));
    const ratings = reviews.filter((row) => key(row.service) === title).map((row) => Number(row.rating)).filter((rating) => rating > 0);
    return {
      ...service,
      bookings: matching.length,
      rating: ratings.length
        ? Number((ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length).toFixed(1))
        : 0,
    };
  });
}
