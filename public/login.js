const form=document.querySelector("#login-form");
const errorBox=document.querySelector("#login-error");
const emailInput=document.querySelector("#email");
const passwordInput=document.querySelector("#password");

if(sessionStorage.getItem("conexHelpToken"))window.location.replace("/");
document.querySelectorAll("[data-demo-email]").forEach((button)=>{
  button.addEventListener("click",()=>{
    emailInput.value=button.dataset.demoEmail;
    passwordInput.value="ConexDemo2026!";
    passwordInput.focus();
  });
});
form.addEventListener("submit",async(event)=>{
  event.preventDefault();
  errorBox.hidden=true;
  const submit=form.querySelector('button[type="submit"]');
  submit.disabled=true;
  try{
    const response=await fetch("/api/auth/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email:emailInput.value.trim(),password:passwordInput.value})});
    const result=await response.json();
    if(!response.ok)throw new Error(result.error||"No se pudo iniciar sesión.");
    sessionStorage.setItem("conexHelpToken",result.token);
    sessionStorage.setItem("conexHelpUser",JSON.stringify(result.user));
    window.location.replace("/");
  }catch(error){errorBox.textContent=error.message;errorBox.hidden=false;}
  finally{submit.disabled=false;}
});
