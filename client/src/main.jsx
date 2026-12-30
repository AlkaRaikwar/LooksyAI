
import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Sparkles,
  Heart,
  ShoppingBag,
  Wallet,
  User,
  ArrowUpRight,
  Plus,
  Scissors,
  Bell,
  Star,
  Send,
  ImagePlus,
  Link2,
  X,
} from "lucide-react";
import "./style.css";


const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || ""
).replace(/\/$/, "");

const api = async (path, opts = {}) => {
  const response = await fetch(`${API_BASE_URL}/api${path}`, {
    headers: { "Content-Type": "application/json" },
    ...opts,
  });

  const data = await response.json();

  if (!response.ok) {
    throw Error(data.error || "Request failed");
  }

  return data;
};


function App() {
  const [tab, setTab] = useState("Discover");
  const [products, setProducts] = useState([]);
  const [cart, setCart] = useState([]);
  const [wish, setWish] = useState([]);
  const [orders, setOrders] = useState([]);
  const [ledger, setLedger] = useState([]);
  const [rfqs, setRfqs] = useState([]);
  const [query, setQuery] = useState("");
  const [attachments, setAttachments] = useState([]);
  const [productUrl, setProductUrl] = useState("");
  const [chat, setChat] = useState([
    {
      role: "assistant",
      text: "Hi! I’m your personal shopping agent. Tell me the occasion, style and budget — I’ll help build your look.",
    },
  ]);
  const [stylingBrief, setStylingBrief] = useState("");
  const [stylingPhoto, setStylingPhoto] = useState(null);
  const [stylingPhotoConsent, setStylingPhotoConsent] = useState(false);
  const [stylingProfile, setStylingProfile] = useState({
    occasion: "", aesthetic: "", colour: "", budget: "",
    desiredImpression: "", fitPreference: "", size: "", height: "", fitNotes: ""
  });
  const [stylingBusy, setStylingBusy] = useState(false);
  const [stylingLook, setStylingLook] = useState(null);
  const [stylingRefinement, setStylingRefinement] = useState("");
  const [stylingApproved, setStylingApproved] = useState(false);
  const [shoppingBusy, setShoppingBusy] = useState(false);
  const [outfitShopping, setOutfitShopping] = useState(null);
  const [shoppingImageConsent, setShoppingImageConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [searchInfo, setSearchInfo] = useState(null);
  const [currentIntent, setCurrentIntent] = useState(null);

  const refresh = async () => {
    try {
      const [c, w, o, l, r] = await Promise.all(
        ["/cart", "/wishlist", "/orders", "/ledger", "/designers/rfq"].map(
          (path) => api(path)
        )
      );

      setCart(c);
      setWish(w);
      setOrders(o);
      setLedger(l);
      setRfqs(r);
    } catch (error) {
      setNotice(error.message);
    }
  };

  useEffect(() => {
    refresh();
  }, []);

  const total = cart.reduce(
    (sum, item) => sum + item.unitPrice * item.quantity,
    0
  );

  const notify = (message) => {
    setNotice(message);
    setTimeout(() => setNotice(""), 3500);
  };

  async function handleImageSelection(event) {
    const selected = Array.from(event.target.files || []);
    event.target.value = "";
    if (attachments.length + selected.length > 3) {
      notify("You can attach up to 3 images.");
      return;
    }

    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
    const validFiles = selected.filter((file) => {
      if (!allowedTypes.includes(file.type)) {
        notify("Only JPG, PNG and WEBP images are supported.");
        return false;
      }
      if (file.size > 2 * 1024 * 1024) {
        notify("Each image must be 2 MB or smaller.");
        return false;
      }
      return true;
    });

    const readFile = (file) => new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve({
        name: file.name,
        type: file.type,
        dataUrl: reader.result,
      });
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

    try {
      const next = await Promise.all(validFiles.map(readFile));
      setAttachments((current) => [...current, ...next].slice(0, 3));
    } catch {
      notify("Could not read the selected image.");
    }
  }

  async function handleStylingPhotoSelection(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      notify("Use a JPG, PNG or WEBP personal reference photo.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      notify("Your reference photo must be 2 MB or smaller.");
      return;
    }

    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      setStylingPhoto({ name: file.name, type: file.type, dataUrl });
      setStylingPhotoConsent(false);
      setStylingLook(null);
      setStylingApproved(false);
    } catch {
      notify("Could not read the selected reference photo.");
    }
  }

  async function generateStylingLook(refinement = "") {
    if (stylingBusy) return;
    if (!stylingBrief.trim()) {
      notify("First describe the outfit and occasion you want.");
      return;
    }
    if (stylingPhoto && !stylingPhotoConsent) {
      notify("Please review and accept the photo-sharing consent before generating.");
      return;
    }

    setStylingBusy(true);
    setStylingApproved(false);
    setShoppingImageConsent(false);
    setOutfitShopping(null);
    try {
      const result = await api("/styling/looks", {
        method: "POST",
        body: JSON.stringify({
          brief: stylingBrief.trim(),
          profile: stylingProfile,
          photo: stylingPhoto?.dataUrl || null,
          photoConsent: stylingPhoto ? stylingPhotoConsent : false,
          refinement
        })
      });
      setStylingLook(result);
      setStylingRefinement("");
      notify("Your look preview is ready. Review it before approving.");
    } catch (error) {
      notify(error.message);
    } finally {
      setStylingBusy(false);
    }
  }

  function approveStylingLook() {
    if (!stylingLook || stylingBusy) return;
    setStylingApproved(true);
    setOutfitShopping(null);
    notify("Look approved. You can now find real products for this outfit.");
  }

  async function shopApprovedLook() {
    if (!stylingLook || !stylingApproved || shoppingBusy) return;
    const budget = Number(stylingProfile.budget);
    if (!shoppingImageConsent) {
      notify("Please consent to sharing the generated look preview with Groq for visual product matching.");
      return;
    }
    if (!Number.isFinite(budget) || budget <= 0) {
      notify("Enter your total outfit budget in INR before searching.");
      return;
    }
    setShoppingBusy(true);
    setOutfitShopping(null);
    try {
      const result = await api("/styling/shop-approved-look", {
        method: "POST",
        body: JSON.stringify({
          approved: true,
          brief: stylingBrief.trim(),
          profile: stylingProfile,
          description: stylingLook.description || "",
          imageUrl: stylingLook.imageUrl,
          imageConsent: shoppingImageConsent,
          budget
        })
      });
      setOutfitShopping(result);
      notify("Product matching is complete. Review each retailer listing and its price.");
    } catch (error) {
      notify(error.message);
    } finally {
      setShoppingBusy(false);
    }
  }

  async function send() {
    if (busy) return;
    const message = query.trim();
    const urls = productUrl.trim() ? [productUrl.trim()] : [];
    if (!message && !attachments.length && !urls.length) return;

    if (urls.length) {
      try {
        const parsed = new URL(urls[0]);
        if (!["http:", "https:"].includes(parsed.protocol)) throw new Error();
      } catch {
        notify("Please enter a valid http or https product URL.");
        return;
      }
    }

    const prompt = message || "Please review my attached fashion reference and product link.";
    const sentAttachments = attachments.map((item) => ({ name: item.name, type: item.type, dataUrl: item.dataUrl }));
    const history = chat.slice(-12).map((item) => ({
      role: item.role,
      content: item.text,
    }));

    setQuery("");
    setProductUrl("");
    setChat((current) => [...current, {
      role: "user",
      text: [message, ...urls].filter(Boolean).join("\n") || (sentAttachments.length ? "Please review these attached images." : prompt),
      images: sentAttachments,
    }]);
    setBusy(true);

    try {
      const result = await api("/agent/chat", {
        method: "POST",
        body: JSON.stringify({
          message: prompt,
          history,
          previousIntent: currentIntent,
          previousProducts: products.map((product) => ({
            name: product.name,
            brand: product.brand,
          })).slice(0, 10),
          imageAttachments: attachments,
          productUrls: urls,
          requestedCount: 5,
        }),
      });
      setAttachments([]);

      setCurrentIntent(result.intent || currentIntent);
      setProducts(result.products || []);
      setSearchInfo(result.search?.status === "completed"
        ? {
            provider: result.search.provider,
            count: result.search.resultCount,
            query: result.search.query,
          }
        : null);

      setChat((current) => [...current, { role: "assistant", text: result.reply }]);
      setTab("Discover");
    } catch (error) {
      setSearchInfo(null);
      setChat((current) => [...current, { role: "assistant", text: error.message }]);
      notify(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function addCart(product) {
    try {
      await api("/cart", {
        method: "POST",
        body: JSON.stringify({ product }),
      });

      await refresh();
      notify("Added to your cart");
    } catch (error) {
      notify(error.message);
    }
  }

  async function addWish(product) {
    try {
      await api("/wishlist", {
        method: "POST",
        body: JSON.stringify({ product }),
      });

      await refresh();
      notify("Saved to wishlist");
    } catch (error) {
      notify(error.message);
    }
  }

  async function checkout() {
    try {
      const data = await api("/checkout", {
        method: "POST",
        body: "{}",
      });

      notify(data.message);
      await refresh();
    } catch (error) {
      notify(error.message);
    }
  }

  const nav = [
    ["Discover", Sparkles],
    ["My wishlist", Heart],
    ["My bag", ShoppingBag],
    ["Designers", Scissors],
    ["Orders & ledger", Wallet],
  ];

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <div className="brandmark">L</div>
          <div>
            <b>
              looksy<span>AI</span>
            </b>
            <small>YOUR PERSONAL STYLIST</small>
          </div>
        </div>

        <div className="side-label">WORKSPACE</div>

        {nav.map(([name, Icon]) => (
          <button
            key={name}
            className={"nav " + (tab === name ? "active" : "")}
            onClick={() => setTab(name)}
          >
            <Icon size={18} />
            {name}
            {name === "My bag" && cart.length > 0 && (
              <em>{cart.length}</em>
            )}
          </button>
        ))}

        <div className="side-bottom">
          <div className="pro-card">
            <Sparkles size={17} />
            <b>Your style, simplified.</b>
            <p>One conversation. A complete look.</p>
          </div>

          <div className="profile">
            <div className="avatar">A</div>
            <div>
              <b>Guest shopper</b>
              <small>Demo workspace</small>
            </div>
            <User size={17} />
          </div>
        </div>
      </aside>

      <main className="main">
        <header>
          <div className="mobilebrand">
            looksy<span>AI</span>
          </div>

          <div className="crumb">
            Workspace <span>/</span> {tab}
          </div>

          <div className="headright">
            <span className="demo">
              <i />
              {searchInfo
                ? "LIVE SHOPPING SEARCH"
                : "SEARCH READY"}
            </span>

            <button
              className="iconbtn"
              onClick={() => setTab("My wishlist")}
            >
              <Bell size={18} />
            </button>

            <div className="avatar small">A</div>
          </div>
        </header>

        <div className="content">
          {notice && <div className="notice">{notice}</div>}

          {tab === "Discover" && (
            <>
              <section className="hero">
                <div className="hero-copy">
                  <div className="eyebrow">
                    <Sparkles size={14} />
                    PERSONAL SHOPPING, REIMAGINED
                  </div>

                  <h1>
                    Your next look
                    <br />
                    <i>starts with a thought.</i>
                  </h1>

                  <p>
                    Tell us what you’re dressing for. Your AI stylist
                    brings the pieces, prices and possibilities together.
                  </p>

                  <div className="hero-pills">
                    <span>✦ Occasion-aware</span>
                    <span>✦ Budget-conscious</span>
                    <span>✦ Your style, always</span>
                  </div>
                </div>

                <div className="hero-art">
                  <img
                    src="https://images.unsplash.com/photo-1483985988355-763728e1935b?w=900"
                    alt="Fashion shopping"
                  />

                  <div className="floating-tag">
                    <Sparkles size={15} />
                    <span>
                      <b>Made around you</b>
                      <small>Your personal edit</small>
                    </span>
                  </div>
                </div>
              </section>

              <section className="assistant-panel">
                <div className="section-head">
                  <div>
                    <div className="eyebrow">THE LOOKSY STUDIO</div>
                    <h2>What are we styling today?</h2>
                  </div>

                  <span className="live-dot">AI STYLIST</span>
                </div>

                <div className="chatbox">
                  {chat.slice(-4).map((message, index) => (
                    <div
                      className={"bubble " + message.role}
                      key={index}
                    >
                      {message.role === "assistant" && (
                        <span className="boticon">
                          <Sparkles size={14} />
                        </span>
                      )}
                      {message.text && <div className="bubble-text">{message.text}</div>}
                      {message.images?.length > 0 && (
                        <div className="bubble-images">
                          {message.images.map((image, imageIndex) => (
                            <img
                              key={image.name + imageIndex}
                              src={image.dataUrl}
                              alt={image.name || "Attached fashion reference"}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                <div className="attachment-preview">
                  {attachments.map((item, index) => (
                    <div className="attachment-thumb" key={item.name + index}>
                      <img src={item.dataUrl} alt={item.name} />
                      <button type="button" onClick={() => setAttachments((current) => current.filter((_, i) => i !== index))} aria-label="Remove image">
                        <X size={13} />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="promptbox">
                  <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    onKeyDown={(event) => event.key === "Enter" && send()}
                    placeholder="e.g. Wedding guest look under ₹2,000, minimal jewellery..."
                  />
                  <button disabled={busy} onClick={send}>
                    {busy ? "Thinking" : <><Send size={16} /> Send</>}
                  </button>
                </div>

                <div className="attachment-tools">
                  <label className="attach-control">
                    <ImagePlus size={15} /> Add image
                    <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={handleImageSelection} />
                  </label>
                  <div className="url-control">
                    <Link2 size={15} />
                    <input value={productUrl} onChange={(event) => setProductUrl(event.target.value)} onKeyDown={(event) => event.key === "Enter" && send()} placeholder="Paste product URL (https://...)" />
                  </div>
                  <small>Up to 3 images · 2 MB each · JPG, PNG, WEBP</small>
                </div>

                <div className="quickprompts">
                  <span>TRY:</span>

                  {[
                    "Wedding under ₹2,000",
                    "Office look under ₹1,500",
                    "Minimal casual outfit",
                  ].map((item) => (
                    <button
                      key={item}
                      onClick={() => setQuery(item)}
                    >
                      {item}
                    </button>
                  ))}
                </div>
              </section>

              <section className="styling-studio">
                <div className="section-head">
                  <div>
                    <div className="eyebrow">PERSONALISED LOOK GENERATOR</div>
                    <h2>Let's create your complete look.</h2>
                    <p className="styling-intro">Describe the occasion and the impression you want to make. Add a personal photo if you want the concept styled around your appearance.</p>
                  </div>
                  <span className="live-dot">ONE STRONG PROPOSAL</span>
                </div>

                <div className="styling-layout">
                  <div className="styling-form">
                    <label className="styling-label">Your styling brief *</label>
                    <textarea
                      className="styling-brief"
                      value={stylingBrief}
                      onChange={(event) => {
                        setStylingBrief(event.target.value);
                        setStylingLook(null);
                        setStylingApproved(false);
                        setShoppingImageConsent(false);
                        setOutfitShopping(null);
                      }}
                      placeholder="e.g. I need a classy wedding guest look for an evening function. I prefer understated luxury, jewel tones and a modern silhouette. Keep the complete look under ₹5,000."
                      maxLength={2000}
                      rows={4}
                    />

                    <div className="styling-fields">
                      <div className="styling-field">
                        <label>Occasion</label>
                        <input value={stylingProfile.occasion} onChange={(event) => {
                          setStylingProfile(current => ({ ...current, occasion: event.target.value }));
                          setStylingLook(null);
                          setStylingApproved(false);
                        }} placeholder="Wedding, office, party..." />
                      </div>
                      <div className="styling-field">
                        <label>Aesthetic / style</label>
                        <input value={stylingProfile.aesthetic} onChange={(event) => {
                          setStylingProfile(current => ({ ...current, aesthetic: event.target.value }));
                          setStylingLook(null);
                          setStylingApproved(false);
                        }} placeholder="Minimal, classic, streetwear..." />
                      </div>
                      <div className="styling-field">
                        <label>Preferred colour</label>
                        <input value={stylingProfile.colour} onChange={(event) => {
                          setStylingProfile(current => ({ ...current, colour: event.target.value }));
                          setStylingLook(null);
                          setStylingApproved(false);
                        }} placeholder="Navy, ivory, black..." />
                      </div>
                      <div className="styling-field">
                        <label>Total budget (₹)</label>
                        <input value={stylingProfile.budget} onChange={(event) => {
                          setStylingProfile(current => ({ ...current, budget: event.target.value }));
                          setStylingLook(null);
                          setStylingApproved(false);
                        }} placeholder="e.g. 5000" inputMode="numeric" />
                      </div>
                      <div className="styling-field">
                        <label>Desired impression</label>
                        <input value={stylingProfile.desiredImpression} onChange={(event) => {
                          setStylingProfile(current => ({ ...current, desiredImpression: event.target.value }));
                          setStylingLook(null);
                          setStylingApproved(false);
                        }} placeholder="Elegant, confident, relaxed..." />
                      </div>
                      <div className="styling-field">
                        <label>Fit preference</label>
                        <input value={stylingProfile.fitPreference} onChange={(event) => {
                          setStylingProfile(current => ({ ...current, fitPreference: event.target.value }));
                          setStylingLook(null);
                          setStylingApproved(false);
                        }} placeholder="Relaxed, regular, tailored..." />
                      </div>
                      <div className="styling-field">
                        <label>Usual clothing size (optional)</label>
                        <input value={stylingProfile.size} onChange={(event) => {
                          setStylingProfile(current => ({ ...current, size: event.target.value }));
                          setStylingLook(null);
                          setStylingApproved(false);
                        }} placeholder="Your preferred size" />
                      </div>
                      <div className="styling-field">
                        <label>Height (optional)</label>
                        <input value={stylingProfile.height} onChange={(event) => {
                          setStylingProfile(current => ({ ...current, height: event.target.value }));
                          setStylingLook(null);
                          setStylingApproved(false);
                        }} placeholder="e.g. 5 ft 6 in" />
                      </div>
                    </div>

                    <div className="styling-field">
                      <label>Fit / proportion notes (optional, self-described)</label>
                      <input value={stylingProfile.fitNotes} onChange={(event) => {
                        setStylingProfile(current => ({ ...current, fitNotes: event.target.value }));
                        setStylingLook(null);
                        setStylingApproved(false);
                      }} placeholder="Anything you want the stylist to account for" />
                    </div>

                    <div className="styling-photo-box">
                      <div>
                        <b>Personal reference photo</b>
                        <small>Optional · one JPG, PNG or WEBP · max 2 MB</small>
                      </div>
                      <label className="styling-upload">
                        <ImagePlus size={15} /> {stylingPhoto ? "Change photo" : "Upload photo"}
                        <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleStylingPhotoSelection} />
                      </label>
                    </div>

                    {stylingPhoto && (
                      <>
                        <div className="styling-photo-preview">
                          <img src={stylingPhoto.dataUrl} alt="Your personal styling reference" />
                          <div>
                            <b>{stylingPhoto.name}</b>
                            <button type="button" className="textbtn" onClick={() => {
                              setStylingPhoto(null);
                              setStylingPhotoConsent(false);
                              setStylingLook(null);
                              setStylingApproved(false);
                            }}><X size={13} /> Remove photo</button>
                          </div>
                        </div>
                        <label className="styling-consent">
                          <input type="checkbox" checked={stylingPhotoConsent} onChange={(event) => setStylingPhotoConsent(event.target.checked)} />
                          <span>I agree to send this photo to fal.ai to create my styling preview. The temporary CDN link is publicly accessible to anyone who has the URL until it expires. LooksyAI does not save it; upload and preview are configured to expire after one hour.</span>
                        </label>
                      </>
                    )}

                    <button className="primary styling-generate" disabled={stylingBusy || !stylingBrief.trim() || (Boolean(stylingPhoto) && !stylingPhotoConsent)} onClick={() => generateStylingLook()}>
                      <Sparkles size={16} /> {stylingBusy ? "Creating your look..." : "Generate my look"}
                    </button>
                  </div>

                  <div className="styling-preview">
                    {stylingLook ? (
                      <>
                        <img className="styling-result-image" src={stylingLook.imageUrl} alt="Generated personalised outfit concept" referrerPolicy="no-referrer" />
                        <div className="styling-result-copy">
                          <div className="eyebrow">YOUR PROPOSED LOOK</div>
                          <p>{stylingLook.description || "Review the complete outfit concept above."}</p>
                          <small>{stylingLook.note} Preview link expires after one hour.</small>
                        </div>
                        {!stylingApproved ? (
                          <div className="styling-review">
                            <label>Want a change? Tell me exactly what to adjust.</label>
                            <textarea value={stylingRefinement} onChange={(event) => setStylingRefinement(event.target.value)} rows={2} placeholder="e.g. Keep the outfit, but change the shoes to block heels and make the jewellery minimal." />
                            <div className="styling-actions">
                              <button className="secondary" disabled={stylingBusy || !stylingRefinement.trim()} onClick={() => generateStylingLook(stylingRefinement)}>
                                {stylingBusy ? "Updating..." : "Refine this look"}
                              </button>
                              <button className="primary" disabled={stylingBusy} onClick={approveStylingLook}>Approve this look <ArrowUpRight size={15} /></button>
                            </div>
                          </div>
                        ) : (
                          <div className="styling-approved"><b>Look approved</b><span>Next, LooksyAI will search real Google Shopping listings for the pieces in this look. Your total budget stays a hard limit.</span></div>
                          <div className="approved-shopping">
                            <label htmlFor="approved-look-budget">Total outfit budget (INR)</label>
                            <div className="approved-shopping-controls">
                              <input id="approved-look-budget" type="number" min="1" max="10000000" value={stylingProfile.budget} onChange={(event) => {
                                setStylingProfile(current => ({ ...current, budget: event.target.value }));
                                setOutfitShopping(null);
                              }} placeholder="e.g. 5000" />
                              <button className="primary" disabled={shoppingBusy || !stylingProfile.budget || !shoppingImageConsent} onClick={shopApprovedLook}>
                                {shoppingBusy ? "Finding products..." : "Find products for this look"}
                              </button>
                            </div>
                            <label className="approved-look-consent"><input type="checkbox" checked={shoppingImageConsent} onChange={(event) => { setShoppingImageConsent(event.target.checked); if (!event.target.checked) setOutfitShopping(null); }} /> Share this generated outfit preview with Groq so the shopping agent can visually identify the garments, footwear and accessories. This is separate from the earlier fal.ai photo consent.</label>
                            <small>Search uses live Google Shopping listings via SerpApi. Prices and availability can change on retailer sites.</small>
                          </div>
                          {outfitShopping && (
                            <div className="outfit-shopping-results">
                              <div className="outfit-shopping-summary">
                                <b>Shopping results</b>
                                <span>{outfitShopping.matchedComponents} of {outfitShopping.componentCount} outfit categories matched</span>
                                {outfitShopping.recommendedTotal !== null && (
                                  <strong>Lowest listed combination: ₹{Number(outfitShopping.recommendedTotal).toLocaleString("en-IN")} / ₹{Number(outfitShopping.totalBudget).toLocaleString("en-IN")}</strong>
                                )}
                              </div>
                              {outfitShopping.components.map((component) => (
                                <div className="outfit-component" key={component.key}>
                                  <div className="outfit-component-heading">
                                    <div><b>{component.name}</b><small>Budget allocation: ₹{Number(component.budgetAllocation).toLocaleString("en-IN")}</small></div>
                                    <span>{component.status === "found" ? "Listings found" : "No matching listing"}</span>
                                  </div>
                                  {component.products.length ? (
                                    <div className="outfit-product-list">
                                      {component.products.map((product) => (
                                        <article className="outfit-product" key={product.id}>
                                          {product.image ? <img src={product.image} alt={product.name} loading="lazy" /> : <div className="outfit-product-no-image">No image</div>}
                                          <div className="outfit-product-info">
                                            <b>{product.name}</b>
                                            <span>{product.source}</span>
                                            <strong>{product.price === null ? "Price not listed" : "₹" + Number(product.price).toLocaleString("en-IN")}</strong>
                                            {product.rating !== null && <small>Rating: {product.rating}/5</small>}
                                            {product.link && <a href={product.link} target="_blank" rel="noreferrer">View retailer listing ↗</a>}
                                          </div>
                                        </article>
                                      ))}
                                    </div>
                                  ) : (
                                    <p className="outfit-no-match">No linked listing was found within this budget allocation. No product has been substituted or fabricated.</p>
                                  )}
                                </div>
                              ))}
                              {outfitShopping.matchedComponents < outfitShopping.componentCount && (
                                <p className="outfit-budget-note">Some outfit pieces were not found within the current budget allocation. You can raise the total budget and search again, or consider a custom design later.</p>
                              )}
                            </div>
                          )}
                        )}
                      </>
                    ) : (
                      <div className="styling-placeholder">
                        <Sparkles size={30} />
                        <b>Your look preview will appear here</b>
                        <span>LooksyAI will create one complete outfit concept first. You can approve it or request specific changes.</span>
                      </div>
                    )}
                  </div>
                </div>
                <p className="styling-privacy-note">Personal photos are optional. If you upload one, it is sent to fal.ai only after your consent. The temporary fal.ai CDN links are publicly accessible to anyone who has the URL until expiry. Request-history storage is disabled, and uploaded reference / generated media are configured for one-hour expiry.</p>
              </section>

              <section className="products-section">
                <div className="section-head">
                  <div>
                    <div className="eyebrow">
                      {searchInfo?.provider || "LIVE PRODUCT DISCOVERY"}
                    </div>

                    <h2>
                      {searchInfo
                        ? `${searchInfo.count} shopping results`
                        : "Search to discover real products"}
                    </h2>
                  </div>

                  <button
                    className="textbtn"
                    onClick={() => setTab("My wishlist")}
                  >
                    View wishlist <ArrowUpRight size={15} />
                  </button>
                </div>

                <div className="product-grid">
                  {products.map((product) => (
                    <Product
                      key={product.id}
                      p={product}
                      addCart={addCart}
                      addWish={addWish}
                    />
                  ))}
                </div>

                {!products.length && (
                  <Empty text="Enter a shopping request above. Live listings will appear here; no demo products are shown." />
                )}
              </section>
            </>
          )}

          {tab === "My wishlist" && (
            <>
              <PageTitle
                title="Your saved edit"
                sub="Keep the pieces you love close."
              />

              <div className="product-grid">
                {wish.map((item) => (
                  <Product
                    key={item.id}
                    p={item.product}
                    addCart={addCart}
                    addWish={addWish}
                  />
                ))}
              </div>

              {!wish.length && (
                <Empty text="Your wishlist is waiting for its first find." />
              )}

              <button
                className="secondary"
                onClick={async () => {
                  try {
                    const data = await api("/wishlist/monitor", {
                      method: "POST",
                      body: "{}",
                    });

                    notify(data.message);
                  } catch (error) {
                    notify(error.message);
                  }
                }}
              >
                <Bell size={16} />
                Check saved-item updates (demo)
              </button>
            </>
          )}

          {tab === "My bag" && (
            <>
              <PageTitle
                title="Your shopping bag"
                sub="Review your selections before checkout."
              />

              <div className="bag-layout">
                <div className="panel">
                  {cart.map((item) => (
                    <div className="bag-item" key={item.id}>
                      <img
                        src={item.product.image}
                        alt={item.product.name}
                      />

                      <div className="bag-info">
                        <b>{item.product.name}</b>
                        <small>
                          {item.product.brand} · Qty {item.quantity}
                        </small>
                        <strong>
                          ₹{item.unitPrice * item.quantity}
                        </strong>
                      </div>
                    </div>
                  ))}

                  {!cart.length && (
                    <Empty text="Your bag is empty. Discover something lovely." />
                  )}
                </div>

                <div className="panel summary">
                  <h3>Order summary</h3>

                  <div>
                    <span>Subtotal</span>
                    <b>₹{total}</b>
                  </div>

                  <div>
                    <span>Delivery</span>
                    <b>To be confirmed</b>
                  </div>

                  <hr />

                  <div className="sumtotal">
                    <span>Estimated total</span>
                    <b>₹{total}</b>
                  </div>

                  <p className="muted">
                    Demo checkout only. No payment will be collected.
                  </p>

                  <button
                    className="primary full"
                    disabled={!cart.length}
                    onClick={checkout}
                  >
                    Continue to demo checkout <ArrowUpRight size={16} />
                  </button>
                </div>
              </div>
            </>
          )}

          {tab === "Designers" && (
            <Designers
              rfqs={rfqs}
              notify={notify}
              refresh={refresh}
            />
          )}

          {tab === "Orders & ledger" && (
            <>
              <PageTitle
                title="Your activity"
                sub="A clear record of demo orders and ledger events."
              />

              <div className="two-col">
                <div className="panel">
                  <h3>Orders</h3>

                  {orders.map((order) => (
                    <div
                      className="record"
                      key={order.id || order.reference}
                    >
                      <b>{order.reference}</b>
                      <span>
                        ₹{order.total} · {order.status}
                      </span>
                    </div>
                  ))}

                  {!orders.length && (
                    <Empty text="No orders yet." />
                  )}
                </div>

                <div className="panel">
                  <h3>Ledger activity</h3>

                  {ledger.map((entry, index) => (
                    <div
                      className="record"
                      key={entry.id || index}
                    >
                      <b>{entry.type}</b>
                      <span>
                        ₹{entry.amount} · {entry.status}
                      </span>
                      <small>{entry.note}</small>
                    </div>
                  ))}

                  {!ledger.length && (
                    <Empty text="No ledger entries yet." />
                  )}
                </div>
              </div>
            </>
          )}

          <footer>
            LOOKSYAI <span>·</span> Your style, thoughtfully found.
            <small>
              Demo catalogue · No live retailer or payment connection
            </small>
          </footer>
        </div>
      </main>
    </div>
  );
}

function Product({ p, addCart, addWish }) {
  return (
    <article className="product">
      <div className="product-image">
        {p.image && (
          <img src={p.image} alt={p.name} />
        )}

        <button
          className="heart"
          onClick={() => addWish(p)}
        >
          <Heart size={17} />
        </button>

        <span className="source">{p.source}</span>
      </div>

      <div className="product-meta">
        <span>{p.category}</span>

        <span>
          {p.rating != null ? (
            <>
              <Star size={12} fill="currentColor" />
              {p.rating}
              {p.reviews != null ? ` (${p.reviews})` : ""}
            </>
          ) : (
            "Rating unavailable"
          )}
        </span>
      </div>

      <h3>{p.name}</h3>
      <small>{p.brand}</small>

      <div className="product-bottom">
        <b>
          {p.price != null
            ? `₹${Number(p.price).toLocaleString("en-IN")}`
            : "Price unavailable"}
        </b>

        <button onClick={() => addCart(p)}>
          <Plus size={15} /> Save
        </button>
      </div>

      {p.matchReasons?.length > 0 && (
        <ul className="match-reasons">
          {p.matchReasons.slice(0, 3).map((reason, index) => (
            <li key={index}>{reason}</li>
          ))}
        </ul>
      )}

      {p.link && (
        <a
          className="retailer-link"
          href={p.link}
          target="_blank"
          rel="noreferrer"
        >
          View retailer listing <ArrowUpRight size={13} />
        </a>
      )}
    </article>
  );
}

function PageTitle({ title, sub }) {
  return (
    <div className="page-title">
      <div className="eyebrow">YOUR LOOKSY SPACE</div>
      <h1>{title}</h1>
      <p>{sub}</p>
    </div>
  );
}

function Empty({ text }) {
  return (
    <div className="empty">
      <div className="empty-icon">
        <ShoppingBag />
      </div>
      {text}
    </div>
  );
}

function Designers({ rfqs, notify, refresh }) {
  const [description, setDescription] = useState("");
  const [occasion, setOccasion] = useState("Wedding");
  const [budget, setBudget] = useState(2000);
  const [location, setLocation] = useState("");

  async function submit(event) {
    event.preventDefault();

    try {
      await api("/designers/rfq", {
        method: "POST",
        body: JSON.stringify({
          description,
          occasion,
          budget,
          location,
        }),
      });

      setDescription("");
      await refresh();
      notify("Demo design request submitted");
    } catch (error) {
      notify(error.message);
    }
  }

  return (
    <>
      <PageTitle
        title="Made just for you"
        sub="Can't find the exact piece? Send a custom-design request."
      />

      <div className="designer-layout">
        <form
          className="panel designer-form"
          onSubmit={submit}
        >
          <div className="eyebrow">CUSTOM DESIGN REQUEST</div>
          <h2>Describe your dream piece.</h2>

          <label>What would you like made?</label>

          <textarea
            required
            value={description}
            onChange={(event) =>
              setDescription(event.target.value)
            }
            placeholder="Describe the outfit, fabric, colour, details and reference..."
          />

          <div className="formrow">
            <div>
              <label>Occasion</label>

              <select
                value={occasion}
                onChange={(event) =>
                  setOccasion(event.target.value)
                }
              >
                <option>Wedding</option>
                <option>Office</option>
                <option>Party</option>
                <option>Casual</option>
              </select>
            </div>

            <div>
              <label>Budget (₹)</label>

              <input
                type="number"
                min="0"
                value={budget}
                onChange={(event) =>
                  setBudget(Number(event.target.value))
                }
              />
            </div>
          </div>

          <label>City / area (optional)</label>

          <input
            value={location}
            onChange={(event) =>
              setLocation(event.target.value)
            }
            placeholder="e.g. Jaipur"
          />

          <button className="primary" type="submit">
            Submit design request <ArrowUpRight size={16} />
          </button>

          <small className="muted">
            This stores a demo RFQ in your local app. It is not sent
            to a real designer.
          </small>
        </form>

        <div className="panel">
          <div className="eyebrow">REQUEST TRACKER</div>
          <h2>Your requests</h2>

          {rfqs.map((request, index) => (
            <div
              className="record"
              key={request.id || index}
            >
              <b>
                {request.occasion} · ₹{request.budget}
              </b>

              <span>{request.status}</span>
              <small>{request.description}</small>
            </div>
          ))}

          {!rfqs.length && (
            <Empty text="Your custom requests will appear here." />
          )}
        </div>
      </div>
    </>
  );
}

createRoot(document.getElementById("root")).render(<App />);
