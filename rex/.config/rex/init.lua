-- ctrl+g, not ctrl+b: Rex captures its prefix before the terminal sees it, and
-- tmux on the Mac Mini uses ctrl+b.
local PREFIX = "ctrl+g"

local function bind(key, action, args)
  rex.bind(PREFIX .. ">" .. key, action, args)
end

-- Press the prefix twice to send it to the program in the pane.
bind(PREFIX, "pane.send_key", { key = PREFIX })
bind("r", "client.config.reload")

bind("\\", "pane.split", { direction = "right" })
bind("shift+-", "pane.split", { direction = "down" })

bind("-", "pane.resize", { direction = "down" })
bind("=", "pane.resize", { direction = "up" })
bind("[", "pane.resize", { direction = "left" })
bind("]", "pane.resize", { direction = "right" })

bind("h", "pane.focus", { direction = "left" })
bind("j", "pane.focus", { direction = "down" })
bind("k", "pane.focus", { direction = "up" })
bind("l", "pane.focus", { direction = "right" })
