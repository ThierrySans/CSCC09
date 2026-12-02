import { getUsername, getTokens, createToken, deleteToken } from "./api.mjs";

const errorBox = document.querySelector("#error_box");

function onError(error) {
  errorBox.textContent = error.message;
  errorBox.style.visibility = "visible";
}

async function refresh() {
  const tokens = await getTokens();
  const list = document.querySelector("#tokens");
  list.replaceChildren();
  for (const token of tokens) {
    const row = document.createElement("li");
    row.classList.add('form_element');
    const expired = token.expiresAt <= Date.now();
    row.textContent = `${token.name} — expires ${new Date(token.expiresAt).toLocaleString()}${token.revoked ? " (revoked)" : expired ? " (expired)" : ""} `;
    if (!token.revoked) {
      const button = document.createElement("button");
      button.classList.add('form_element');
      button.textContent = "Revoke";
      button.addEventListener("click", async () => {
        try {
          await deleteToken(token.id);
          await refresh();
        } catch (err) {
          onError(err);
        }
      });
      row.append(button);
    }
    list.append(row);
  }
}


if (!getUsername()) { window.location.replace("/login.html"); } 
else{
  await refresh();
  document
    .querySelector("#token_form")
    .addEventListener("submit", async (event) => {
      event.preventDefault();
      try {
        const fields = new FormData(event.target);
        const result = await createToken(fields.get("name"), Number(fields.get("days"))); 
        document.querySelector("#token_value").value = result.token;
        document.querySelector("#new_token").hidden = false;
        await refresh();
      } catch (err) {
        onError(err);
      }
    });
}
