// Friend-request helpers shared by friends.js and profile.js.
// A declined or cancelled request deletes the row, so a person can ask again later.
const Social = (() => {
  async function relation(me, other) {
    const { data } = await sb.from("friendships").select("id,requester_id,addressee_id,status")
      .or(`and(requester_id.eq.${me},addressee_id.eq.${other}),and(requester_id.eq.${other},addressee_id.eq.${me})`).limit(1);
    const row = data && data[0];
    if (!row) return { state: "none" };
    if (row.status === "accepted") return { state: "friends", row };
    return { state: row.requester_id === me ? "sent" : "received", row };
  }
  async function request(me, other) {
    const { error } = await sb.from("friendships").insert({ requester_id: me, addressee_id: other });
    if (error) throw error;
    sb.from("notifications").insert({ user_id: other, actor_id: me, type: "friend_request" }).then(() => {});
  }
  async function accept(row, me) {
    const { error } = await sb.from("friendships").update({ status: "accepted" }).eq("id", row.id);
    if (error) throw error;
    sb.from("notifications").insert({ user_id: row.requester_id, actor_id: me, type: "friend_accept" }).then(() => {});
  }
  async function remove(id) {
    const { error } = await sb.from("friendships").delete().eq("id", id);
    if (error) throw error;
  }
  return { relation, request, accept, remove };
})();