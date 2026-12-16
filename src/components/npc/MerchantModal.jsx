import React, { useState } from 'react';
import { ITEM_BY_ID, MERCHANT_CATALOG } from '../../data/npcSpawnPoints.js';

const CATEGORIES = ['All', 'Arrows', 'Food', 'Potions', 'Treasure', 'Equipment'];

export default function MerchantModal({
  merchant,
  playerState,
  onBuy,
  onSell,
  onUseItem,
  onClose,
}) {
  const [category, setCategory] = useState('All');

  if (!merchant) return null;

  const {
    gold = 0,
    hp = 100,
    maxHp = 100,
    quiverArrows = 0,
    inventory = {},
    equipment = {},
  } = playerState;

  const filteredCatalog =
    category === 'All'
      ? MERCHANT_CATALOG
      : MERCHANT_CATALOG.filter((item) => item.category === category);

  const ownedItems = Object.entries(inventory).filter(([, qty]) => qty > 0);

  return (
    <div
      className="modal-overlay merchant-overlay"
      onClick={onClose}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div
        className="modal-card glass merchant-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="merchant-header">
          <div>
            <div className="menu-badge">MERCHANT TRADING POST</div>
            <h2 style={{ margin: '6px 0 2px 0' }}>{merchant.name}</h2>
            <span className="merchant-sub">{merchant.shopTitle}</span>
          </div>
          <div className="merchant-wallet">
            <div className="wallet-pill">🪙 {gold} Gold</div>
            <div className="wallet-pill">🏹 {quiverArrows} Arrows</div>
            <div className="wallet-pill">❤️ {Math.round(hp)}/{maxHp} HP</div>
            <button type="button" className="pill-btn" onClick={onClose}>
              Close (ESC / E)
            </button>
          </div>
        </div>

        <div className="merchant-tabs">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              className={`pill-btn ${category === cat ? 'active' : ''}`}
              onClick={() => setCategory(cat)}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="merchant-columns">
          {/* Buy Column */}
          <div className="merchant-pane">
            <div className="pane-title">Buy Supplies &amp; Gear</div>
            <div className="merchant-list">
              {filteredCatalog.map((item) => {
                const isEquip = item.category === 'Equipment';
                const equipSlot = item.effect?.equipSlot;
                const alreadyOwned = isEquip && equipSlot && equipment[equipSlot];
                const canAfford = gold >= item.price;

                return (
                  <div key={item.id} className="merchant-row">
                    <div className="item-icon">{item.icon}</div>
                    <div className="item-info">
                      <div className="item-name">
                        {item.name}
                        <span className="item-cat">{item.category}</span>
                      </div>
                      <div className="item-desc">{item.desc}</div>
                    </div>
                    <button
                      type="button"
                      className={`pill-btn ${canAfford && !alreadyOwned ? 'buy-btn' : ''}`}
                      disabled={!canAfford || alreadyOwned}
                      onClick={() => onBuy(item)}
                    >
                      {alreadyOwned ? 'Equipped' : `Buy · ${item.price}g`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Sell / Bag Column */}
          <div className="merchant-pane">
            <div className="pane-title">Your Satchel (Sell or Use)</div>
            <div className="merchant-list">
              {/* Quick Sell Surplus Arrows */}
              {quiverArrows >= 10 && (
                <div className="merchant-row">
                  <div className="item-icon">🏹</div>
                  <div className="item-info">
                    <div className="item-name">
                      Wooden Arrows (x10)
                      <span className="item-cat">Stock: {quiverArrows}</span>
                    </div>
                    <div className="item-desc">Sell spare bundle of 10 arrows.</div>
                  </div>
                  <button
                    type="button"
                    className="pill-btn sell-btn"
                    onClick={() => onSell('arrows_bundle')}
                  >
                    Sell · +10g
                  </button>
                </div>
              )}

              {ownedItems.length === 0 && quiverArrows < 10 && (
                <div className="merchant-empty">
                  Your satchel is empty. Defeat Forest Hunters or Dragons to loot Treasure &amp; Supplies!
                </div>
              )}

              {ownedItems.map(([itemId, qty]) => {
                const item = ITEM_BY_ID[itemId];
                if (!item) return null;
                const canUse = item.category === 'Food' || item.category === 'Potions';
                return (
                  <div key={itemId} className="merchant-row">
                    <div className="item-icon">{item.icon}</div>
                    <div className="item-info">
                      <div className="item-name">
                        {item.name} <span className="item-qty">x{qty}</span>
                      </div>
                      <div className="item-desc">{item.desc}</div>
                    </div>
                    <div className="item-actions">
                      {canUse && (
                        <button
                          type="button"
                          className="pill-btn active"
                          onClick={() => onUseItem(itemId)}
                        >
                          Use
                        </button>
                      )}
                      <button
                        type="button"
                        className="pill-btn sell-btn"
                        onClick={() => onSell(itemId)}
                      >
                        Sell · +{item.sellPrice}g
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
