package com.eduglobin.library.search;

import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.Array;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.*;

@Repository
public class LibrarySearchRepository {

    private final NamedParameterJdbcTemplate jdbcTemplate;

    public LibrarySearchRepository(NamedParameterJdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public List<LibraryCandidate> findCandidates(SearchCriteria criteria) {
        StringBuilder sql = new StringBuilder();
        MapSqlParameterSource params = new MapSqlParameterSource();

        sql.append("SELECT l.id, l.name, l.locality, l.city, COALESCE(l.address, '') as address, '' as description, COALESCE(l.is_free, FALSE) as is_free, COALESCE(l.allow_visitor_passes, TRUE) as allow_visitor_passes, l.monthly_price, l.rating, l.girls_safety_score, l.ac_available, ");
        sql.append("l.amenities, l.focused_exams, l.seating_type, l.has_girls_section, l.is_published, ");
        sql.append("CASE WHEN l.geo_point IS NOT NULL THEN ST_Y(l.geo_point::geometry) ELSE 0.0 END as lat, CASE WHEN l.geo_point IS NOT NULL THEN ST_X(l.geo_point::geometry) ELSE 0.0 END as lng, ");
        sql.append("COALESCE((SELECT COUNT(*) FROM seat_desks sd WHERE sd.library_id = l.id AND sd.current_status = 'AVAILABLE' AND COALESCE(sd.allocation_type, 'NON_RESERVED') = 'NON_RESERVED'), 0) as available_seats ");

        if (criteria.getLat() != null && criteria.getLng() != null) {
            sql.append(", ST_Distance(l.geo_point, ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography) as distance_m ");
            params.addValue("lat", criteria.getLat());
            params.addValue("lng", criteria.getLng());
        } else {
            sql.append(", 0.0 as distance_m ");
        }

        sql.append("FROM libraries l ");
        sql.append("WHERE l.approval_status = 'APPROVED' AND l.is_published = TRUE ");

        // Name / Semantic Keyword Query search across Name, Locality, City, Address
        if (criteria.getQuery() != null && !criteria.getQuery().isBlank()) {
            String q = criteria.getQuery().trim().toLowerCase().replace("iiit", "iit");
            String[] tokens = q.split("\\s+");
            for (int i = 0; i < tokens.length; i++) {
                String paramName = "token_" + i;
                sql.append("AND (");
                sql.append("  LOWER(l.name) LIKE :").append(paramName).append(" OR ");
                sql.append("  LOWER(l.locality) LIKE :").append(paramName).append(" OR ");
                sql.append("  LOWER(l.city) LIKE :").append(paramName).append(" OR ");
                sql.append("  LOWER(COALESCE(l.address, '')) LIKE :").append(paramName);
                sql.append(") ");
                params.addValue(paramName, "%" + tokens[i] + "%");
            }
        }

        if (criteria.getLat() != null && criteria.getLng() != null && criteria.getRadiusKm() != null) {
            sql.append("AND ST_DWithin(l.geo_point, ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography, :radiusMeters) ");
            params.addValue("radiusMeters", criteria.getRadiusKm() * 1000);
        }

        // City-based search (case-insensitive, partial match)
        if (criteria.getCity() != null && !criteria.getCity().isBlank()) {
            sql.append("AND (LOWER(l.city) LIKE :cityPattern OR LOWER(l.locality) LIKE :cityPattern OR LOWER(l.state) LIKE :cityPattern) ");
            params.addValue("cityPattern", "%" + criteria.getCity().toLowerCase().trim() + "%");
        }

        if (criteria.getMaxMonthlyPrice() != null) {
            sql.append("AND l.monthly_price <= :maxMonthlyPrice ");
            params.addValue("maxMonthlyPrice", criteria.getMaxMonthlyPrice());
        }

        if (criteria.getMinSafetyScore() != null) {
            sql.append("AND l.girls_safety_score >= :minSafetyScore ");
            params.addValue("minSafetyScore", criteria.getMinSafetyScore());
        }

        if (criteria.getAcRequired() != null && criteria.getAcRequired()) {
            sql.append("AND l.ac_available = TRUE ");
        }

        if (criteria.getGirlsOnlyOnly() != null && criteria.getGirlsOnlyOnly()) {
            sql.append("AND l.has_girls_section = TRUE ");
        }

        if (criteria.getSeatingType() != null && !criteria.getSeatingType().isBlank()) {
            sql.append("AND l.seating_type = :seatingType ");
            params.addValue("seatingType", criteria.getSeatingType());
        }

        if (criteria.getExamFocus() != null && !criteria.getExamFocus().isEmpty()) {
            sql.append("AND l.focused_exams && CAST(:examFocus AS text[]) ");
            params.addValue("examFocus", criteria.getExamFocus().toArray(new String[0]));
        }

        if (criteria.getAmenities() != null && !criteria.getAmenities().isEmpty()) {
            sql.append("AND l.amenities @> CAST(:amenities AS text[]) ");
            params.addValue("amenities", criteria.getAmenities().toArray(new String[0]));
        }

        if (criteria.getShift() != null && !criteria.getShift().isBlank()) {
            sql.append("AND EXISTS (SELECT 1 FROM shifts s WHERE s.library_id = l.id AND s.shift_name ILIKE :shift) ");
            params.addValue("shift", "%" + criteria.getShift() + "%");
        }

        int limit = criteria.getLimit() != null ? criteria.getLimit() : 100;
        sql.append("LIMIT :limit");
        params.addValue("limit", limit);

        return jdbcTemplate.query(sql.toString(), params, this::mapRowToCandidate);
    }

    private LibraryCandidate mapRowToCandidate(ResultSet rs, int rowNum) throws SQLException {
        LibraryCandidate c = new LibraryCandidate();
        c.setId(UUID.fromString(rs.getString("id")));
        c.setName(rs.getString("name"));
        c.setLocality(rs.getString("locality"));
        c.setCity(rs.getString("city"));
        c.setAddress(rs.getString("address"));
        c.setDescription(rs.getString("description"));
        c.setIsFree(rs.getBoolean("is_free"));
        c.setAllowVisitorPasses(rs.getBoolean("allow_visitor_passes"));
        c.setDistanceM(rs.getDouble("distance_m"));
        c.setMonthlyPrice(rs.getDouble("monthly_price"));
        c.setRating(rs.getDouble("rating"));
        c.setGirlsSafetyScore(rs.getInt("girls_safety_score"));
        c.setAcAvailable(rs.getBoolean("ac_available"));
        c.setAmenities(convertSqlArrayToList(rs.getArray("amenities")));
        c.setFocusedExams(convertSqlArrayToList(rs.getArray("focused_exams")));
        c.setSeatingType(rs.getString("seating_type"));
        c.setHasGirlsSection(rs.getBoolean("has_girls_section"));
        c.setLat(rs.getDouble("lat"));
        c.setLng(rs.getDouble("lng"));
        c.setAvailableSeats(rs.getInt("available_seats"));
        return c;
    }

    private List<String> convertSqlArrayToList(Array array) throws SQLException {
        if (array == null) {
            return Collections.emptyList();
        }
        String[] javaArray = (String[]) array.getArray();
        return javaArray != null ? Arrays.asList(javaArray) : Collections.emptyList();
    }
}