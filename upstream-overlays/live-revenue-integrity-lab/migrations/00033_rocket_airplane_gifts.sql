-- +goose Up
-- 新增旗舰豪华礼物：私人飞机（次贵 3999 金币）与星舰火箭（最贵 5999 金币）
INSERT INTO gift_catalog (gift_id, display_name, coin_price, match_points, diamond_reward, enabled, category)
VALUES
    ('AIRPLANE', 'Airplane', 3999, 3999, 3999, TRUE, 'premium'),
    ('ROCKET', 'Rocket', 5999, 5999, 5999, TRUE, 'premium')
ON DUPLICATE KEY UPDATE
    display_name = VALUES(display_name),
    coin_price = VALUES(coin_price),
    match_points = VALUES(match_points),
    diamond_reward = VALUES(diamond_reward),
    enabled = VALUES(enabled),
    category = VALUES(category);

-- +goose Down
DELETE FROM gift_catalog WHERE gift_id IN ('AIRPLANE', 'ROCKET');
