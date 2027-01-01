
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

// Demo mode is on by default so the styling flow can be presented without provider credits.
// Set VITE_STYLING_DEMO_MODE=false in the frontend environment to use live fal.ai generation.
const STYLING_DEMO_MODE = import.meta.env.VITE_STYLING_DEMO_MODE !== "false";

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
  const [stylingBrief, setStylingBrief] = useState("Create a confident college farewell look with a black leather biker jacket over a black-and-white striped top, high-waisted light-wash distressed denim shorts, knee-high black leather boots and a small black crossbody bag. Add subtle silver jewellery and bracelets. Keep the silhouette flattering, slightly fitted and comfortable. Total budget: ₹5,000.");
  const [stylingPhoto, setStylingPhoto] = useState(null);
  const [stylingPhotoConsent, setStylingPhotoConsent] = useState(false);
  const [stylingProfile, setStylingProfile] = useState({
    occasion: "College Farewell Party",
    aesthetic: "Edgy modern Indo-Western street style",
    colour: "Black with subtle silver accents",
    budget: "5000",
    desiredImpression: "Confident, graceful and stylish",
    fitPreference: "Comfortable and slightly fitted",
    size: "M",
    height: "5'5\"",
    fitNotes: "Flattering silhouette; black leather biker jacket, striped top, high-waisted distressed denim shorts, knee-high black boots, black crossbody bag and silver accessories."
  });
  const [stylingBusy, setStylingBusy] = useState(false);
  const [stylingLook, setStylingLook] = useState(null);
  const [stylingRefinement, setStylingRefinement] = useState("");
  const [stylingApproved, setStylingApproved] = useState(false);
  const [shoppingBusy, setShoppingBusy] = useState(false);
  const [outfitShopping, setOutfitShopping] = useState(null);
  const [shoppingPage, setShoppingPage] = useState(false);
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
    if (!STYLING_DEMO_MODE && stylingPhoto && !stylingPhotoConsent) {
      notify("Please review and accept the photo-sharing consent before generating.");
      return;
    }

    setStylingBusy(true);
    setStylingApproved(false);
    setShoppingImageConsent(false);
    setOutfitShopping(null);
    try {
      if (STYLING_DEMO_MODE) {
        // Static illustrative sample: no API request, photo upload, or provider credits.
        await new Promise((resolve) => setTimeout(resolve, 700));
        const refinementText = refinement.trim()
          ? ` Requested adjustment: ${refinement.trim()}`
          : "";
        setStylingLook({
          status: "demo",
          imageUrl: "/assets/looksyai-demo-best-pick.webp",
          description: `Sample styling direction for ${stylingProfile.occasion || "your occasion"}: a black leather biker jacket over a black-and-white striped top, high-waisted light-wash distressed denim shorts, knee-high black leather boots, a black crossbody bag and subtle silver jewellery. The look is edgy, confident and comfortably fitted, within the sample ₹5,000 budget. This is a fixed showcase example, not an AI transformation of the uploaded photo.${refinementText}`,
          note: "Demo sample only. The image is illustrative and is not generated from your uploaded photo."
        });
        setStylingRefinement("");
        notify("Demo look is ready. No fal.ai credits were used.");
        return;
      }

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
    if (!Number.isFinite(budget) || budget <= 0) {
      notify("Enter your total outfit budget in INR before searching.");
      return;
    }
    setShoppingBusy(true);
    setOutfitShopping(null);
    try {
      if (STYLING_DEMO_MODE) {
        const { buildStylingShoppingDemo, buildFinalOutfitReport } = await import("./data/styling-shopping-demo.js");
        await new Promise((resolve) => setTimeout(resolve, 650));
        const demoResults = buildStylingShoppingDemo(budget);
        demoResults.finalReport = buildFinalOutfitReport(demoResults);
        setOutfitShopping(demoResults);
        notify("Demo product comparison is ready. These are illustrative sample listings, not live stock.");
        return;
      }
      if (!shoppingImageConsent) {
        notify("Please consent to sharing the generated look preview with Groq for visual product matching.");
        return;
      }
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

        <div className={shoppingPage ? "content shopping-page-active" : "content"}>
          {notice && <div className="notice">{notice}</div>}

          {shoppingPage && outfitShopping && (
            <section className="shopping-page">
              <div className="shopping-page-top">
                <button className="shopping-back" onClick={() => setShoppingPage(false)}>← Back to styling studio</button>
                <span className="shopping-page-kicker"><Sparkles size={14}/> YOUR PERSONAL SHOPPING EDIT</span>
                <h1>Your look, <em>beautifully put together.</em></h1>
                <p>Compare the complete outfit combinations selected around your style and budget.</p>
              </div>
              <div className="shopping-page-stats">
                <div><small>YOUR TOTAL BUDGET</small><strong>₹{Number(outfitShopping.totalBudget).toLocaleString("en-IN")}</strong></div>
                <div><small>OUTFIT CATEGORIES</small><strong>{outfitShopping.matchedComponents}/{outfitShopping.componentCount}</strong></div>
                <div><small>RECOMMENDED TOTAL</small><strong>₹{Number(outfitShopping.recommendedTotal || 0).toLocaleString("en-IN")}</strong></div>
              </div>
              {outfitShopping.demo && <p className="shopping-demo-note">✨ DEMO COLLECTION · Product details, ratings and prices are illustrative samples, not verified live listings or stock.</p>}
              {outfitShopping.finalReport?.length > 0 && (
                <section className="shopping-report">
                  <div className="shopping-report-heading"><span>THE LOOKSYAI EDIT</span><h2>Three ways to complete your look</h2><p>Ranked by visual match, indicative quality, customer rating and total cost.</p></div>
                  <div className="shopping-rank-grid">
                    {outfitShopping.finalReport.map((option) => (
                      <article className={`shopping-rank-card rank-${option.rank}`} key={option.rank}>
                        <div className="shopping-rank-label"><span>{option.rank === 1 ? "✦ BEST MATCH" : option.rank === 2 ? "ALSO A GREAT MATCH" : "BUDGET ALTERNATIVE"}</span><b>#{option.rank}</b></div>
                        <h3>{option.title}</h3><div className="shopping-score">{option.score}% <small>style match</small></div>
                        <div className="shopping-total"><small>TOTAL PAYABLE</small><strong>₹{option.total.toLocaleString("en-IN")}</strong></div>
                        <div className={option.remaining >= 0 ? "shopping-budget-good" : "shopping-budget-over"}>{option.remaining >= 0 ? `₹${option.remaining.toLocaleString("en-IN")} under budget` : `₹${Math.abs(option.remaining).toLocaleString("en-IN")} over budget`}</div>
                        <div className="shopping-items">{option.products.map((product,index) => <div className="shopping-item" key={product.id}><span>{index+1}</span><div><b>{product.componentName}</b><small>{product.name} · {product.source}</small><small>{product.matchScore}% match · {product.qualityLabel} quality</small></div><strong>₹{Number(product.price).toLocaleString("en-IN")}</strong></div>)}</div>
                      </article>
                    ))}
                  </div>
                </section>
              )}
              <section className="shopping-catalogue"><div className="shopping-report-heading"><span>SHOP THE DETAILS</span><h2>Explore each outfit piece</h2><p>Compare available sample listings by category.</p></div>
                {outfitShopping.components.map(component => <div className="shopping-category" key={component.key}><div className="shopping-category-title"><h3>{component.name}</h3><span>{component.products.length} options</span></div><div className="outfit-product-list">{component.products.map(product => <article className="outfit-product" key={product.id}>{product.image ? <img src={product.image} alt={product.name} loading="lazy"/> : <div className="outfit-product-no-image">No image</div>}<div className="outfit-product-info"><b>{product.name} {product.recommended && <em className="outfit-product-best-pick">Best match</em>}</b><span>{product.source}</span><strong>{product.price === null ? "Price not listed" : `₹${Number(product.price).toLocaleString("en-IN")}`}</strong>{product.qualityLabel && <small>Quality: {product.qualityLabel}</small>}{product.matchScore !== undefined && <small>Look match: {product.matchScore}%</small>}{product.link && <a href={product.link} target="_blank" rel="noreferrer">View retailer search ↗</a>}</div></article>)}</div></div>)}
              </section>
              <button className="shopping-back shopping-bottom-back" onClick={() => setShoppingPage(false)}>← Back to styling studio</button>
            </section>
          )}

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
                        {!STYLING_DEMO_MODE ? (
                          <label className="styling-consent">
                            <input type="checkbox" checked={stylingPhotoConsent} onChange={(event) => setStylingPhotoConsent(event.target.checked)} />
                            <span>I agree to send this photo to fal.ai to create my styling preview. The temporary CDN link is publicly accessible to anyone who has the URL until it expires. LooksyAI does not save it; upload and preview are configured to expire after one hour.</span>
                          </label>
                        ) : (
                          <div className="styling-demo-photo-note">Demo mode is active. Your uploaded photo stays in this browser and is not sent to any image provider.</div>
                        )}
                      </>
                    )}

                    <button className="primary styling-generate" disabled={stylingBusy || !stylingBrief.trim() || (!STYLING_DEMO_MODE && Boolean(stylingPhoto) && !stylingPhotoConsent)} onClick={() => generateStylingLook()}>
                      <Sparkles size={16} /> {stylingBusy ? "Creating your look..." : "Generate my look"}
                    </button>
                  </div>

                  <div className="styling-preview">
                    {STYLING_DEMO_MODE && <div className="styling-demo-banner"><Sparkles size={13} /> DEMO PREVIEW · NO PROVIDER CREDITS USED</div>}
                    {stylingLook ? (
                      <>
                        <img className="styling-result-image" src={stylingLook.imageUrl} alt="Generated personalised outfit concept" referrerPolicy="no-referrer" />
                        <div className="styling-result-copy">
                          <div className="eyebrow">YOUR PROPOSED LOOK</div>
                          <p>{stylingLook.description || "Review the complete outfit concept above."}</p>
                          <small>{stylingLook.note} {stylingLook.status === "demo" ? "This is a fixed sample, not a personalized image transformation." : "Preview link expires after one hour."}</small>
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
                          <>
                            <div className="styling-approved"><b>Look approved</b><span>{STYLING_DEMO_MODE ? "Explore a multi-platform shopping demo with sample products and illustrative prices. No retailer APIs are called." : "Your approved look is ready for product matching."}</span></div>
                            <div className="approved-shopping">
                            <label htmlFor="approved-look-budget">Total outfit budget (INR)</label>
                            <div className="approved-shopping-controls">
                              <input id="approved-look-budget" type="number" min="1" max="10000000" value={stylingProfile.budget} onChange={(event) => {
                                setStylingProfile(current => ({ ...current, budget: event.target.value }));
                                setOutfitShopping(null);
                              }} placeholder="e.g. 5000" />
                              <button className="primary" disabled={shoppingBusy || !stylingProfile.budget || (!STYLING_DEMO_MODE && !shoppingImageConsent)} onClick={async () => { await shopApprovedLook(); setShoppingPage(true); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
                                {shoppingBusy ? "Finding products..." : "Compare products across platforms"}
                              </button>
                            </div>
                            {!STYLING_DEMO_MODE && <label className="approved-look-consent"><input type="checkbox" checked={shoppingImageConsent} onChange={(event) => { setShoppingImageConsent(event.target.checked); if (!event.target.checked) setOutfitShopping(null); }} /> Share this generated outfit preview with Groq so the shopping agent can visually identify the garments, footwear and accessories. This is separate from the earlier fal.ai photo consent.</label>}
                            <small>{STYLING_DEMO_MODE ? "Demo data only: product names, prices, ratings and sample comparisons are illustrative, not verified listings or stock." : "Search uses live Google Shopping listings via SerpApi. Prices and availability can change on retailer sites."}</small>
                          </div>
                          {outfitShopping && !shoppingPage && (
                            <div className="outfit-shopping-results">
                              {outfitShopping.demo && <p className="outfit-budget-note">DEMO CATALOGUE — Product names, prices, ratings, quality labels and match scores are illustrative sample data, not verified live listings or stock. Retailer links open platform search pages.</p>}
                              <div className="outfit-shopping-summary">
                                <b>{outfitShopping.demo ? "Multi-platform sample comparison" : "Shopping results"}</b>
                                <span>{outfitShopping.matchedComponents} of {outfitShopping.componentCount} outfit categories matched</span>
                                {outfitShopping.recommendedTotal !== null && (
                                  <strong>{outfitShopping.demo ? "Suggested sample combination" : "Lowest listed combination"}: ₹{Number(outfitShopping.recommendedTotal).toLocaleString("en-IN")} / ₹{Number(outfitShopping.totalBudget).toLocaleString("en-IN")}</strong>
                                )}
                              </div>
                              {outfitShopping.finalReport?.length > 0 && (
                                <section className="final-outfit-report">
                                  <div className="final-report-heading">
                                    <div className="eyebrow">LOOKSYAI'S FINAL SELECTION</div>
                                    <h3>Complete outfit recommendation report</h3>
                                    <p>Ranked by visual match, indicative quality, customer rating and total cost.</p>
                                  </div>
                                  {outfitShopping.finalReport.map((option) => (
                                    <article className="final-outfit-option" key={option.rank}>
                                      <div className="final-option-top">
                                        <div><span className="final-rank">#{option.rank}</span><div><b>{option.title}</b><small>{option.score}% overall suitability</small></div></div>
                                        <div className="final-option-total"><small>Total payable</small><strong>₹{option.total.toLocaleString("en-IN")}</strong></div>
                                      </div>
                                      <div className="final-option-budget">
                                        <span>Budget ₹{Number(outfitShopping.totalBudget).toLocaleString("en-IN")}</span>
                                        <b className={option.remaining >= 0 ? "budget-positive" : "budget-over"}>{option.remaining >= 0 ? `₹${option.remaining.toLocaleString("en-IN")} remaining` : `₹${Math.abs(option.remaining).toLocaleString("en-IN")} over budget`}</b>
                                      </div>
                                      <div className="final-option-products">
                                        {option.products.map((product, index) => (
                                          <div className="final-option-product" key={product.id}>
                                            <span className="final-product-number">{index + 1}</span>
                                            <div><b>{product.componentName}</b><small>{product.name} · {product.source}</small><small>{product.matchScore}% look match · {product.qualityLabel} quality</small></div>
                                            <strong>₹{Number(product.price).toLocaleString("en-IN")}</strong>
                                          </div>
                                        ))}
                                      </div>
                                    </article>
                                  ))}
                                  <p className="final-report-disclaimer">Demo report: scores, quality labels, ratings and prices are illustrative sample data, not independently verified product assessments or live checkout totals.</p>
                                </section>
                              )}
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
                                            <b>{product.name} {product.recommended && <em className="outfit-product-best-pick">Best match</em>}</b>
                                            <span>{product.source}</span>
                                            <strong>{product.price === null ? "Price not listed" : "₹" + Number(product.price).toLocaleString("en-IN")}</strong>
                                            {product.qualityLabel && <small>Quality: {product.qualityLabel}</small>}
                                            {product.matchScore !== undefined && <small>Look match: {product.matchScore}%</small>}
                                            {product.rating !== null && <small>Sample rating: {product.rating}/5</small>}
                                            {product.matchReasons?.length > 0 && <small>{product.matchReasons.join(" · ")}</small>}
                                            {product.link && <a href={product.link} target="_blank" rel="noreferrer">{STYLING_DEMO_MODE ? "Search on retailer ↗" : "View retailer listing ↗"}</a>}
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
                          </>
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
                <p className="styling-privacy-note">{STYLING_DEMO_MODE ? "Demo mode is active: the form and preview flow use a fixed sample image. Uploaded reference photos remain in the browser and are not sent to fal.ai." : "Personal photos are optional. If you upload one, it is sent to fal.ai only after your consent. The temporary fal.ai CDN links are publicly accessible to anyone who has the URL until expiry. Request-history storage is disabled, and uploaded reference / generated media are configured for one-hour expiry."}</p>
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
  const [budget, setBudget] = useState(5000);
  const [location, setLocation] = useState("");
  const [designers, setDesigners] = useState([]);
  const [selected, setSelected] = useState([]);
  const [searchBusy, setSearchBusy] = useState(false);
  const [saveBusy, setSaveBusy] = useState(false);
  const [quoteDrafts, setQuoteDrafts] = useState({});
  const [responseDrafts, setResponseDrafts] = useState({});
  const [responseBusy, setResponseBusy] = useState({});

  function whatsappDraft(designer, briefText = description, details = {}) {
    let digits = String(designer.phone || "").split("").filter(char => char >= "0" && char <= "9").join("");
    if (digits.length === 10) digits = "91" + digits;
    if (!digits) return null;
    const message = [
      `Hello ${designer.name}, I found your studio through LooksyAI.`,
      "I am looking for a custom outfit and wanted to check whether you take made-to-order requests.",
      `Occasion: ${details.occasion || occasion}`,
      `Design brief: ${briefText}`,
      `My maximum budget: ₹${Number(details.budget ?? budget).toLocaleString("en-IN")}`,
      `Location: ${details.location || location}`,
      "Could you please share whether this is feasible, your quotation, what is included, and the expected delivery timeline?"
    ].join(String.fromCharCode(10));
    return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
  }

  async function search(event) {
    event.preventDefault();
    if (description.trim().length < 10 || location.trim().length < 2 || Number(budget) <= 0) {
      notify("Add a detailed design brief, city/area and valid budget first.");
      return;
    }
    setSearchBusy(true);
    setDesigners([]);
    setSelected([]);
    try {
      const result = await api("/designers/search", {
        method: "POST",
        body: JSON.stringify({ description: description.trim(), occasion, budget: Number(budget), location: location.trim() })
      });
      setDesigners(result.designers || []);
      notify(result.designers?.length ? `Found ${result.designers.length} local business listings.` : "No local designer listings were returned. Try a nearby city or a broader area.");
    } catch (error) {
      notify(error.message);
    } finally {
      setSearchBusy(false);
    }
  }

  async function saveShortlist() {
    const chosen = designers.filter(item => selected.includes(item.id));
    if (!chosen.length) {
      notify("Select at least one designer to save your shortlist.");
      return;
    }
    setSaveBusy(true);
    try {
      await api("/designers/rfq", {
        method: "POST",
        body: JSON.stringify({ description: description.trim(), occasion, budget: Number(budget), location: location.trim(), designers: chosen })
      });
      await refresh();
      notify("Custom design brief and designer shortlist saved.");
    } catch (error) {
      notify(error.message);
    } finally {
      setSaveBusy(false);
    }
  }

  function negotiationWhatsAppUrl(designer, draft) {
    let digits = String(designer.phone || "").split("").filter(char => char >= "0" && char <= "9").join("");
    if (digits.length === 10) digits = "91" + digits;
    return digits && draft ? `https://wa.me/${digits}?text=${encodeURIComponent(draft)}` : null;
  }

  async function analyseResponse(request, designer) {
    const key = `${request.id}:${designer.name}`;
    const message = String(responseDrafts[key] || "").trim();
    if (message.length < 10) {
      notify("Paste the designer's actual reply first (at least 10 characters).");
      return;
    }
    setResponseBusy(current => ({ ...current, [key]: true }));
    try {
      await api(`/designers/rfq/${encodeURIComponent(request.id)}/analyze-response`, {
        method: "POST",
        body: JSON.stringify({ designerName: designer.name, message })
      });
      await refresh();
      setResponseDrafts(current => ({ ...current, [key]: "" }));
      notify("Designer reply analysed and saved. Review all extracted details before negotiating.");
    } catch (error) {
      notify(error.message);
    } finally {
      setResponseBusy(current => ({ ...current, [key]: false }));
    }
  }

  async function saveQuote(requestId, designerName) {
    const draft = quoteDrafts[`${requestId}:${designerName}`] || {};
    try {
      await api(`/designers/rfq/${encodeURIComponent(requestId)}/quotes`, {
        method: "POST",
        body: JSON.stringify({ designerName, amount: Number(draft.amount), deliveryDays: Number(draft.deliveryDays), notes: draft.notes || "" })
      });
      await refresh();
      setQuoteDrafts(current => ({ ...current, [`${requestId}:${designerName}`]: {} }));
      notify("Quotation saved. It is marked as user-provided, not independently verified.");
    } catch (error) {
      notify(error.message);
    }
  }

  return (
    <>
      <PageTitle
        title="Made just for you"
        sub="Find local designers, share your custom brief yourself and compare the quotations you receive."
      />

      <div className="designer-layout designer-agent-layout">
        <form className="panel designer-form" onSubmit={search}>
          <div className="eyebrow">CUSTOM DESIGN BRIEF</div>
          <h2>Describe your dream piece.</h2>
          <label>What should the designer create?</label>
          <textarea required minLength={10} maxLength={2000} value={description} onChange={event => setDescription(event.target.value)} placeholder="Describe outfit type, fabric, colour, silhouette, embroidery, fit and any reference details..." />
          <div className="formrow">
            <div>
              <label>Occasion</label>
              <select value={occasion} onChange={event => setOccasion(event.target.value)}>
                <option>Wedding</option><option>Office</option><option>Party</option><option>Casual</option><option>Festive</option><option>Other</option>
              </select>
            </div>
            <div>
              <label>Maximum budget (₹)</label>
              <input type="number" min="1" max="10000000" value={budget} onChange={event => setBudget(event.target.value)} />
            </div>
          </div>
          <label>City / area</label>
          <input required minLength={2} maxLength={120} value={location} onChange={event => setLocation(event.target.value)} placeholder="e.g. Jaipur, Rajasthan" />
          <button className="primary" type="submit" disabled={searchBusy}>{searchBusy ? "Searching local designers..." : "Find local designers"} <ArrowUpRight size={16} /></button>
          <small className="muted">Uses live Google Maps business listings through SerpApi. LooksyAI does not independently verify these businesses or contact them.</small>
        </form>

        <div className="panel designer-results-panel">
          <div className="eyebrow">LOCAL DESIGNER DISCOVERY</div>
          <h2>Designer shortlist</h2>
          {designers.length > 0 ? (
            <>
              <div className="designer-results-toolbar">
                <span>{selected.length} selected · {designers.length} listings</span>
                <button type="button" className="primary" disabled={!selected.length || saveBusy} onClick={saveShortlist}>{saveBusy ? "Saving..." : "Save selected shortlist"}</button>
              </div>
              <div className="designer-cards">
                {designers.map(designer => (
                  <article className="designer-card" key={designer.id}>
                    <label className="designer-select">
                      <input type="checkbox" checked={selected.includes(designer.id)} onChange={event => setSelected(current => event.target.checked ? [...current, designer.id] : current.filter(id => id !== designer.id))} />
                      <span>Select designer</span>
                    </label>
                    <h3>{designer.name}</h3>
                    {designer.rating !== null && <div className="designer-rating"><Star size={13} /> {designer.rating.toFixed(1)} {designer.reviewCount !== null ? `(${designer.reviewCount} reviews)` : ""}</div>}
                    <p>{designer.address}</p>
                    <div className="designer-contact-links">
                      {designer.phone ? <><a href={`tel:${designer.phone.replace(/[^+0-9]/g, "")}`}>Call {designer.phone}</a>{whatsappDraft(designer) && <a href={whatsappDraft(designer)} target="_blank" rel="noreferrer">WhatsApp brief ↗</a>}</> : <span>Phone not listed</span>}
                      {designer.website && <a href={designer.website} target="_blank" rel="noreferrer">Website ↗</a>}
                      {designer.mapsUrl && <a href={designer.mapsUrl} target="_blank" rel="noreferrer">Maps ↗</a>}
                    </div>
                  </article>
                ))}
              </div>
              <p className="designer-disclaimer">Listing details come from Google Maps via SerpApi and are not independently verified. Call the business to confirm custom-design services, current phone number, pricing, delivery date and availability. No designer has been contacted by LooksyAI.</p>
            </>
          ) : (
            <Empty text={searchBusy ? "Searching for local designer listings..." : "Enter your design brief and location to discover local designers."} />
          )}
        </div>
      </div>

      <section className="panel designer-request-tracker">
        <div className="eyebrow">SAVED REQUESTS & QUOTATIONS</div>
        <h2>Your custom design requests</h2>
        {rfqs.map(request => (
          <article className="designer-rfq-card" key={request.id}>
            <div className="designer-rfq-heading">
              <div><b>{request.occasion} · ₹{Number(request.budget).toLocaleString("en-IN")} max</b><small>{request.location} · {request.status}</small></div>
              <span>Not contacted by LooksyAI</span>
            </div>
            <p>{request.description}</p>
            <div className="saved-designer-list">
              {(request.designers || []).map(designer => (
                <div className="saved-designer" key={designer.id}>
                  <div><b>{designer.name}</b><small>{designer.address}</small></div>
                  {designer.phone ? <><a href={`tel:${designer.phone.replace(/[^+0-9]/g, "")}`}>{designer.phone}</a>{whatsappDraft(designer, request.description, request) && <a href={whatsappDraft(designer, request.description, request)} target="_blank" rel="noreferrer">WhatsApp brief ↗</a>}</> : <span>No phone listed</span>}
                </div>
              ))}
            </div>
            <div className="designer-response-entry">
              <b>AI designer reply analysis</b>
              <p>Paste the actual message you received. LooksyAI will extract stated price, delivery, inclusions and missing terms, then prepare a negotiation draft. Nothing is sent automatically.</p>
              {(request.designers || []).map(designer => {
                const key = `${request.id}:${designer.name}`;
                const draft = responseDrafts[key] || "";
                return (
                  <div className="designer-response-form" key={key}>
                    <strong>{designer.name}</strong>
                    <textarea value={draft} onChange={event => setResponseDrafts(current => ({ ...current, [key]: event.target.value }))} maxLength={6000} placeholder="Paste the designer's WhatsApp message, email reply or quotation..." />
                    <button type="button" className="secondary" disabled={Boolean(responseBusy[key]) || draft.trim().length < 10} onClick={() => analyseResponse(request, designer)}>{responseBusy[key] ? "Analysing..." : "Analyse designer reply"}</button>
                  </div>
                );
              })}
              {(request.responses || []).map(response => {
                const designer = (request.designers || []).find(item => item.name === response.designerName);
                const analysis = response.analysis || {};
                const waUrl = designer ? negotiationWhatsAppUrl(designer, analysis.negotiationDraft) : null;
                return (
                  <article className="designer-analysis-card" key={response.id}>
                    <div className="designer-analysis-heading"><b>{response.designerName}</b><small>{new Date(response.receivedAt).toLocaleString()}</small></div>
                    <p>{analysis.summary}</p>
                    <div className="designer-analysis-facts">
                      <span><small>Quoted price</small><b>{analysis.quotedPriceINR != null ? `₹${Number(analysis.quotedPriceINR).toLocaleString("en-IN")}` : "Not stated"}</b></span>
                      <span><small>Delivery</small><b>{analysis.deliveryDays != null ? `${analysis.deliveryDays} days` : "Not stated"}</b></span>
                      <span><small>Advance</small><b>{analysis.advanceINR != null ? `₹${Number(analysis.advanceINR).toLocaleString("en-IN")}` : "Not stated"}</b></span>
                    </div>
                    {analysis.includes?.length > 0 && <p><b>Includes:</b> {analysis.includes.join(", ")}</p>}
                    {analysis.exclusions?.length > 0 && <p><b>Excludes:</b> {analysis.exclusions.join(", ")}</p>}
                    {analysis.paymentTerms && <p><b>Payment terms:</b> {analysis.paymentTerms}</p>}
                    {analysis.quoteValidity && <p><b>Quote validity:</b> {analysis.quoteValidity}</p>}
                    {analysis.missingDetails?.length > 0 && <p><b>Ask before agreeing:</b> {analysis.missingDetails.join(", ")}</p>}
                    {analysis.concerns?.length > 0 && <p><b>Potential concerns:</b> {analysis.concerns.join(", ")}</p>}
                    <details><summary>Original designer message</summary><p>{response.originalMessage}</p></details>
                    {analysis.negotiationDraft && <div className="designer-negotiation-draft"><b>Suggested reply (review before sending)</b><p>{analysis.negotiationDraft}</p>{waUrl && <a href={waUrl} target="_blank" rel="noreferrer">Open WhatsApp draft ↗</a>}</div>}
                    <small className="designer-ai-disclaimer">AI extraction may be inaccurate. Confirm every term with the designer. This analysis is not a verified contract or designer commitment.</small>
                  </article>
                );
              })}
            </div>
            <div className="designer-quote-entry">
              <b>Record a quotation you received</b>
              {(request.designers || []).map(designer => {
                const key = `${request.id}:${designer.name}`;
                const draft = quoteDrafts[key] || {};
                return (
                  <div className="designer-quote-form" key={key}>
                    <strong>{designer.name}</strong>
                    <input aria-label={`Quote amount from ${designer.name}`} type="number" min="1" placeholder="Quote ₹" value={draft.amount || ""} onChange={event => setQuoteDrafts(current => ({ ...current, [key]: { ...current[key], amount: event.target.value } }))} />
                    <input aria-label={`Delivery days from ${designer.name}`} type="number" min="1" max="365" placeholder="Delivery days" value={draft.deliveryDays || ""} onChange={event => setQuoteDrafts(current => ({ ...current, [key]: { ...current[key], deliveryDays: event.target.value } }))} />
                    <input aria-label={`Notes from ${designer.name}`} placeholder="Inclusions / notes (optional)" value={draft.notes || ""} onChange={event => setQuoteDrafts(current => ({ ...current, [key]: { ...current[key], notes: event.target.value } }))} />
                    <button type="button" className="secondary" onClick={() => saveQuote(request.id, designer.name)}>Save quote</button>
                  </div>
                );
              })}
            </div>
            {(request.quotes || []).length > 0 && (
              <div className="designer-quotes">
                <b>Quotes received (lowest amount first)</b>
                {[...request.quotes].sort((a,b) => a.amount - b.amount || a.deliveryDays - b.deliveryDays).map(quote => (
                  <div className="designer-quote-row" key={quote.id}>
                    <strong>{quote.designerName}</strong><span>₹{Number(quote.amount).toLocaleString("en-IN")}</span><span>{quote.deliveryDays} days</span><small>{quote.notes || "No additional notes"} · User-entered quotation</small>
                  </div>
                ))}
              </div>
            )}
          </article>
        ))}
        {!rfqs.length && <Empty text="Saved design briefs and quotations will appear here." />}
      </section>
    </>
  );
}

createRoot(document.getElementById("root")).render(<App />);
