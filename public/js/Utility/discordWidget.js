const discordWidgetUrl = "https://discord.com/api/guilds/1325743148432887818/widget.json";
const discordGuildId = "1325743148432887818";
const discordInviteHosts = new Set(["discord.gg", "discord.com", "www.discord.com"]);

function discordText(key, fallback) {
  const value = window.siteTranslations?.widgets?.[key];
  return typeof value === "string" ? value : fallback;
}

function safeInviteUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && discordInviteHosts.has(url.hostname) ? url.href : null;
  } catch {
    return null;
  }
}

class DiscordWidget {
  constructor(container, endpoint, refreshInterval = 60_000) {
    this.container = container;
    this.endpoint = endpoint;
    this.refreshInterval = refreshInterval;
    this.inviteUrl = null;
    this.guildIconUrl = null;
    this.lastRefresh = 0;
    this.card = null;
    this.hasLoaded = false;
    this.render();
    this.refresh();
    // Skip polling while the tab is hidden; refresh as soon as it becomes visible again.
    window.setInterval(() => {
      if (!document.hidden) this.refresh();
    }, this.refreshInterval);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && Date.now() - this.lastRefresh >= this.refreshInterval) this.refresh();
    });
  }

  /** Renders the card as a real link when an invite is available, otherwise as static content. */
  render({ name = "nivereq", status = "", onlineCount = null } = {}) {
    const card = document.createElement(this.inviteUrl ? "a" : "div");
    card.className = "community-card";
    if (this.inviteUrl) {
      card.href = this.inviteUrl;
      card.target = "_blank";
      card.rel = "noopener noreferrer";
    }

    const icon = document.createElement("span");
    icon.className = "community-icon";
    icon.setAttribute("aria-hidden", "true");
    if (this.guildIconUrl) {
      const image = document.createElement("img");
      image.src = this.guildIconUrl;
      image.alt = "";
      image.width = 56;
      image.height = 56;
      image.onerror = () => { image.replaceWith(Object.assign(document.createElement("i"), { className: "bi bi-discord" })); };
      icon.append(image);
    } else {
      icon.innerHTML = '<i class="bi bi-discord"></i>';
    }

    const copy = document.createElement("span");
    copy.className = "community-copy";
    const title = document.createElement("span");
    title.className = "server-name";
    title.textContent = name;
    const statusLine = document.createElement("span");
    statusLine.className = "community-status";
    if (onlineCount !== null) {
      const dot = document.createElement("span");
      dot.className = "status-dot";
      dot.setAttribute("aria-hidden", "true");
      const label = document.createElement("span");
      label.textContent = discordText("discordOnline", "{count} members online").replace("{count}", onlineCount);
      statusLine.append(dot, label);
    } else {
      statusLine.textContent = status;
    }
    copy.append(title, statusLine);
    card.append(icon, copy);

    if (this.inviteUrl) {
      const arrow = document.createElement("i");
      arrow.className = "bi bi-arrow-up-right community-arrow";
      arrow.setAttribute("aria-hidden", "true");
      card.append(arrow);
    }

    this.card = card;
    this.container.replaceChildren(card);
  }

  async refresh() {
    this.lastRefresh = Date.now();
    await window.translationsReady;
    if (!this.hasLoaded) this.render({ status: discordText("discordLoading", "Loading…") });
    try {
      const response = await fetch(this.endpoint);
      if (!response.ok) throw new Error(`Discord widget request failed (${response.status}).`);
      const data = await response.json();
      const serverName = String(data.name || "").trim();
      this.inviteUrl = safeInviteUrl(data.instant_invite);
      if (!this.guildIconUrl && typeof data.icon === "string" && /^[a-zA-Z0-9_]+$/.test(data.icon)) {
        this.guildIconUrl = `https://cdn.discordapp.com/icons/${discordGuildId}/${data.icon}.png?size=128`;
      }
      if (!this.guildIconUrl && this.inviteUrl) {
        this.guildIconUrl = await this.fetchGuildIcon(this.inviteUrl);
      }
      this.hasLoaded = true;
      this.render({ name: serverName || "Discord", onlineCount: Number(data.presence_count) || 0 });
    } catch (error) {
      console.info("Discord live status is unavailable.", error);
      if (!this.card?.querySelector(".status-dot")) {
        this.render({ status: discordText("discordUnavailable", "Discord status is temporarily unavailable.") });
      }
    }
  }

  async fetchGuildIcon(inviteUrl) {
    try {
      const inviteCode = new URL(inviteUrl).pathname.split("/").filter(Boolean).at(-1);
      if (!inviteCode) return null;
      const response = await fetch(`https://discord.com/api/v10/invites/${encodeURIComponent(inviteCode)}`);
      if (!response.ok) return null;
      const invite = await response.json();
      if (invite.guild?.id !== discordGuildId || !/^[a-zA-Z0-9_]+$/.test(invite.guild.icon || "")) return null;
      return `https://cdn.discordapp.com/icons/${discordGuildId}/${invite.guild.icon}.png?size=128`;
    } catch {
      return null;
    }
  }
}

const discordContainer = document.getElementById("discord-widget");
if (discordContainer) new DiscordWidget(discordContainer, discordWidgetUrl);
