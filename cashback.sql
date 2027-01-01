-- One row per client. Both periods are kept as published.
CREATE VIEW cashback_client_mart AS
SELECT
    client_id,
    cb_merch_before AS partner_cashback_before,
    cb_merch_last_3_month AS partner_cashback_recent,
    cb_bank_before AS bank_cashback_before,
    cb_bank_last_3_month AS bank_cashback_recent,
    cnt_communication AS communications,
    cnt_view AS offer_views,
    cnt_activation AS offer_activations,
    "Air_before" + "Beauty shop_before" + "Book store_before" + "Children_before" + "Cinema_before" + "Clothes_before" + "Electronics_before" + "Fastfood_before" + "Fuel_before" + "House_before" + "Jewelry_before" + "Other_before" + "Pet shop_before" + "Pharmacies_before" + "Supermarkets_before" + "Taxi_before" + "Transport_before" AS spending_before,
    "Air" + "Beauty shop" + "Book store" + "Children" + "Cinema" + "Clothes" + "Electronics" + "Fastfood" + "Fuel" + "House" + "Jewelry" + "Other" + "Pet shop" + "Pharmacies" + "Supermarkets" + "Taxi" + "Transport" AS spending_recent,
    cb_merch_before = 0 AS zero_prior_partner_cashback,
    cb_merch_last_3_month > 0 AS positive_recent_partner_cashback,
    cnt_activation > 0 AS activated_any_offer
FROM cashback_raw;

CREATE VIEW cashback_metrics AS
WITH totals AS (
    SELECT
        COUNT(*) AS clients,
        SUM(positive_recent_partner_cashback) AS recipients,
        SUM(zero_prior_partner_cashback) AS eligible,
        SUM(zero_prior_partner_cashback * positive_recent_partner_cashback) AS transitions,
        SUM(partner_cashback_recent) AS net_cashback,
        SUM(activated_any_offer) AS activators
    FROM cashback_client_mart
),
components AS (
    SELECT 1 AS metric_id, 'partner_cashback_recipient_rate' AS metric,
           recipients AS numerator, clients AS denominator, 'percent' AS unit
    FROM totals
    UNION ALL
    SELECT 2, 'zero_to_positive_partner_cashback_rate', transitions, eligible, 'percent'
    FROM totals
    UNION ALL
    SELECT 3, 'avg_net_partner_cashback_per_client', net_cashback, clients, 'source_amount_units'
    FROM totals
    UNION ALL
    SELECT 4, 'offer_activation_rate', activators, clients, 'percent'
    FROM totals
)
SELECT metric_id, metric, numerator, denominator,
       ROUND(1.0 * numerator / NULLIF(denominator, 0) *
             CASE WHEN unit = 'percent' THEN 100 ELSE 1 END, 2) AS value,
       unit
FROM components;
