//! Where a request may go. A local model is on this computer and nowhere else, and what goes
//! out over the internet is always encrypted.

use std::net::IpAddr;

use reqwest::Url;

use crate::error::{AppError, Result};
use crate::model::{AiModel, AiPlace};

pub struct Address {
    base: String,
    /// Such as `localhost:11434`.
    pub host: String,
    /// The scheme, host and port. A key belongs to one of these, and goes nowhere else.
    pub origin: String,
}

impl Address {
    pub fn read(place: AiPlace, typed: &str) -> Result<Self> {
        let typed = typed.trim().trim_end_matches('/');
        if typed.is_empty() {
            return Err(AppError::invalid("Type the address of the server."));
        }
        let url = Url::parse(typed)
            .ok()
            .filter(|url| matches!(url.scheme(), "http" | "https") && url.host_str().is_some())
            .ok_or_else(|| {
                AppError::invalid("This is not an address. It starts with http:// or https://.")
            })?;
        if !url.username().is_empty()
            || url.password().is_some()
            || url.query().is_some()
            || url.fragment().is_some()
        {
            return Err(AppError::invalid("Leave names, keys and everything after a ? out of the address."));
        }
        let name =
            url.host_str().unwrap_or_default().trim_matches(['[', ']']).trim_end_matches('.').to_lowercase();
        let ip: Option<IpAddr> = name.parse().ok();
        let here = name == "localhost" || ip.is_some_and(|ip| ip.is_loopback());
        if place == AiPlace::Local && !here {
            return Err(AppError::invalid(format!(
                "{name} is not this computer. A local model has an address that starts with http://localhost. Choose Cloud for this one."
            )));
        }
        let at_home = here || name.ends_with(".local") || ip.is_some_and(at_home);
        if url.scheme() == "http" && !at_home {
            return Err(AppError::invalid(
                "Use https:// for a server on the internet, so nobody can read along.",
            ));
        }
        let port = url.port().map(|port| format!(":{port}")).unwrap_or_default();
        Ok(Self {
            base: typed.into(),
            host: format!("{}{port}", url.host_str().unwrap_or_default()),
            origin: url.origin().ascii_serialization(),
        })
    }

    pub fn join(&self, path: &str) -> String {
        format!("{}/{path}", self.base)
    }
}

/// In my own network.
fn at_home(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(ip) => ip.is_private() || ip.is_link_local(),
        IpAddr::V6(ip) => ip.is_unique_local() || ip.is_unicast_link_local(),
    }
}

/// The address of a model that can be asked something.
pub fn of(place: AiPlace, model: &AiModel) -> Result<Address> {
    let name = model.model.trim();
    if name.is_empty() {
        return Err(AppError::invalid("Choose a model in Settings first."));
    }
    // Ollama runs these on its own servers, although the address is this computer.
    if place == AiPlace::Local && name.to_lowercase().ends_with("cloud") {
        return Err(AppError::invalid(format!(
            "“{name}” runs on the servers of Ollama, not on this computer. To use it, choose Cloud and give this address there."
        )));
    }
    Address::read(place, &model.url)
}

#[cfg(test)]
#[allow(clippy::unwrap_used)]
mod tests {
    use super::*;

    #[test]
    fn a_local_model_is_on_this_computer() {
        for good in [
            "http://localhost:11434/v1",
            "http://127.0.0.1:1234/v1/",
            "http://[::1]:8080",
            "https://LOCALHOST/v1",
        ] {
            assert!(Address::read(AiPlace::Local, good).is_ok(), "{good}");
        }
        for bad in [
            "http://192.168.1.4:11434/v1",
            "https://api.openai.com/v1",
            "http://localhost.evil.com/v1",
            "http://127.0.0.1.evil.com",
            "",
        ] {
            assert!(Address::read(AiPlace::Local, bad).is_err(), "{bad}");
        }
        let model = |name: &str| AiModel {
            model: name.into(),
            url: "http://localhost:11434/v1".into(),
            ..AiModel::default()
        };
        assert!(of(AiPlace::Local, &model("gpt-oss:120b-cloud")).is_err());
        assert!(of(AiPlace::Cloud, &model("gpt-oss:120b-cloud")).is_ok());
        assert!(of(AiPlace::Local, &model(" ")).is_err());
    }

    #[test]
    fn the_internet_needs_https() {
        for good in ["https://api.anthropic.com/v1", "http://192.168.1.4:8000/v1", "http://box.local/v1"] {
            assert!(Address::read(AiPlace::Cloud, good).is_ok(), "{good}");
        }
        for bad in [
            "http://api.openai.com/v1",
            "ftp://x.com",
            "https://me:secret@x.com/v1",
            "https://x.com/v1?key=1",
            "x.com",
        ] {
            assert!(Address::read(AiPlace::Cloud, bad).is_err(), "{bad}");
        }
        let address = Address::read(AiPlace::Cloud, "https://x.com:8443/api/v1/").unwrap();
        assert_eq!((address.host.as_str(), address.origin.as_str()), ("x.com:8443", "https://x.com:8443"));
        assert_eq!(address.join("models"), "https://x.com:8443/api/v1/models");
    }
}
